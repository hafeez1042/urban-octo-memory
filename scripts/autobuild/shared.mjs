import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "../..");
export const PM = path.join(ROOT, ".pm");
export const LOGS = path.join(PM, "logs");

export const log = (msg) => console.log(`[autobuild ${new Date().toLocaleTimeString()}] ${msg}`);

export const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};
