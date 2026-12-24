import fs from "node:fs";
import path from "node:path";
import { UserError } from "./errors.ts";
import { DATA_DIR } from "./paths.ts";

const OWNER_ONLY = 0o600;

export const readJson = <T>(file: string, fallback: T): T => {
  try {
    // Some editors on Windows put a mark in front of the text.
    return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")) as T;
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

const parseLines = <T>(text: string) => text.split("\n").flatMap(parseLine<T>);

/** One JSON value per line. Lines that cannot be read are left out. */
export const readJsonLines = <T>(file: string): T[] =>
  fs.existsSync(file) ? parseLines<T>(fs.readFileSync(file, "utf8")) : [];

/** The lines in a part of a file. The first and last are left out when the part begins or ends inside them. */
export const readJsonLinesBetween = <T>(file: string, start: number, end: number): T[] => {
  const descriptor = fs.openSync(file, "r");
  try {
    const buffer = Buffer.alloc(end - start);
    const size = fs.readSync(descriptor, buffer, 0, buffer.length, start);
    return parseLines<T>(buffer.toString("utf8", 0, size));
  } finally {
    fs.closeSync(descriptor);
  }
};

export const dataFile = (...parts: string[]) => path.join(DATA_DIR, ...parts);

/** The access token is in this folder, so git must never see it, whatever the project itself ignores. */
export const hideDataFromGit = () => {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(dataFile(".gitignore"), "*\n");
};
