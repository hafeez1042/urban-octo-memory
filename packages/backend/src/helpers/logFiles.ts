import { appendFile, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { Writable } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
import * as winston from "winston";
import { CHANGE_MESSAGE } from "../events/logChange";
import { logger } from "./logger";

const CLOSE_TIMEOUT_MS = 2000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** `web`, `postgres` and `migrate` are written by the other containers of `docker-compose.yml`. */
const LOG_FILE = /^(?:app|error|audit|web|postgres|migrate)-(\d{4}-\d{2}-\d{2})\.log$/;

export interface ILogFileOptions {
  folder: string;
  keepDays: number;
}

/** Not through the logger: that would end up in the same file. */
const report = (problem: string, error: unknown) =>
  void process.stderr.write(`${problem}: ${String(error)}\n`);

/** In UTC, like the times in the lines. */
const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);

const removeOld = async ({ folder, keepDays }: ILogFileOptions) => {
  const oldest = toDay(Date.now() - keepDays * DAY_MS);
  const files = await readdir(folder);
  const old = files.filter((file) => (LOG_FILE.exec(file)?.[1] ?? oldest) < oldest);
  // Another instance may have removed it already.
  await Promise.all(old.map((file) => rm(path.join(folder, file), { force: true })));
};

/** Appends to `<name>-<day>.log`. A full disk or a read-only folder is reported and never stops the application. */
class DailyFile extends Writable {
  private day = "";
  private hasFailed = false;

  constructor(
    private readonly options: ILogFileOptions,
    private readonly name: string,
  ) {
    super({ decodeStrings: false });
  }

  override _write(line: string, _encoding: string, done: () => void) {
    void this.append(line).then(done);
  }

  override _writev(lines: { chunk: string }[], done: () => void) {
    void this.append(lines.map(({ chunk }) => chunk).join("")).then(done);
  }

  private append = async (text: string) => {
    const day = toDay(Date.now());
    const { folder } = this.options;
    try {
      if (day !== this.day) {
        await mkdir(folder, { recursive: true });
        await removeOld(this.options).catch((error: unknown) => report("Cannot delete old log files", error));
      }
      await appendFile(path.join(folder, `${this.name}-${day}.log`), text);
      this.day = day;
      this.hasFailed = false;
    } catch (error) {
      this.day = "";
      if (!this.hasFailed) report(`Cannot write the log file "${this.name}"`, error);
      this.hasFailed = true;
    }
  };
}

const onlyChanges = winston.format((info) => info.message === CHANGE_MESSAGE && info);

/** One file a day for everything, one for the errors, and one for who changed what. The terminal still gets all. */
export const logToFiles = (options: ILogFileOptions) => {
  const app = new DailyFile(options, "app");
  const error = new DailyFile(options, "error");
  const audit = new DailyFile(options, "audit");
  const eol = "\n";
  const transports = [
    new winston.transports.Stream({ stream: app, eol }),
    new winston.transports.Stream({ stream: error, eol, level: "error" }),
    // Its own level: LOG_LEVEL=warn must not hide who changed what.
    new winston.transports.Stream({ stream: audit, eol, level: "info", format: onlyChanges() }),
  ];
  for (const transport of transports) logger.add(transport);

  /** Call it before the process ends: resolves when the last line is in the file. */
  return async () => {
    for (const transport of transports) logger.remove(transport);
    const closed = [app, error, audit].map((file) => new Promise<void>((resolve) => file.end(resolve)));
    // A disk that hangs must not keep the application from ending.
    await Promise.race([Promise.all(closed), sleep(CLOSE_TIMEOUT_MS)]);
  };
};
