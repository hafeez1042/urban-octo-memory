import fs from "node:fs";
import { parseEnv } from "node:util";

const API_PORT = "3000";
const WEB_PORT = 3021;

/**
 * The ports of this project on this computer, from the API's own settings: `PORT` is where it listens, and
 * `CORS_ORIGIN` is the address of the web app. So several projects can run at once, and both sides always agree.
 */
export const readDevPorts = (file: string, env: NodeJS.ProcessEnv) => {
  const saved = fs.existsSync(file) ? parseEnv(fs.readFileSync(file, "utf8")) : {};
  // As in the API: the environment counts more than the file, and an empty value means not set.
  const read = (name: string) => env[name] || saved[name];
  const origin = read("CORS_ORIGIN") ?? "";
  return {
    api: read("PORT") || API_PORT,
    web: (URL.canParse(origin) && Number(new URL(origin).port)) || WEB_PORT,
  };
};
