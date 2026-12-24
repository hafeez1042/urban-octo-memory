import fs from "node:fs";
import path from "node:path";
import { UserError } from "./errors.ts";
import { DATA_DIR } from "./paths.ts";

const OWNER_ONLY = 0o600;

export const readJson = <T>(file: string, fallback: T): T => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw new UserError(`${file} is not readable JSON. Correct or delete it.`, 500);
  }
};

/** Written to a temporary file first, so a crash never leaves half a file. */
export const writeJson = (file: string, value: unknown) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: OWNER_ONLY });
  try {
    fs.renameSync(temporary, file);
  } catch {
    // Windows refuses while another program, such as a virus scanner, has the file open.
    fs.copyFileSync(temporary, file);
    fs.rmSync(temporary, { force: true });
  }
};

const parseLine = <T>(line: string): T[] => {
  try {
    return [JSON.parse(line) as T];
  } catch {
    // The last line may still be being written, or a crash cut it off.
    return [];
  }
};

/** One JSON value per line. Lines that cannot be read are left out. */
export const readJsonLines = <T>(file: string): T[] =>
  fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").flatMap(parseLine<T>) : [];

export const dataFile = (...parts: string[]) => path.join(DATA_DIR, ...parts);
