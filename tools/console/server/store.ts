import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./paths.ts";

const OWNER_ONLY = 0o600;

export const readJson = <T>(file: string, fallback: T): T => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw new Error(`${path.basename(file)} is not readable JSON`, { cause: error });
  }
};

/** Written to a temporary file first, so a crash never leaves half a file. */
export const writeJson = (file: string, value: unknown) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: OWNER_ONLY });
  fs.renameSync(temporary, file);
};

export const dataFile = (...parts: string[]) => path.join(DATA_DIR, ...parts);
