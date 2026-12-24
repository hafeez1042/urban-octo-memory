import type { Server } from "node:http";
import type { ISettings } from "../shared/types.ts";
import { ROOT, toComparable } from "./paths.ts";
import { dataFile, readJson, writeJson } from "./store.ts";

/** Loopback only: this server runs commands and has no sign-in. */
const HOST = "127.0.0.1";
const FIRST_PORT = 4400;
const LAST_PORT = 4499;
const ANSWER_MS = 5000;
const FILE = dataFile("port.json");

const isOwnConsole = async (port: number) => {
  const url = `http://${HOST}:${port}/api/settings`;
  const response = await fetch(url, { signal: AbortSignal.timeout(ANSWER_MS) }).catch(() => null);
  const settings = (await response?.json().catch(() => null)) as Partial<ISettings> | null | undefined;
  return settings?.folder !== undefined && toComparable(settings.folder) === toComparable(ROOT);
};

/** Returns the port of the console that is open for this project, if there is one. */
export const findOpenConsole = async () => {
  const { port } = readJson<{ port?: number }>(FILE, {});
  return port !== undefined && (await isOwnConsole(port)) ? port : null;
};

const tryPort = (server: Server, port: number) =>
  new Promise<boolean>((resolve, reject) => {
    const onError = (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") resolve(false);
      else reject(error);
    };
    server.once("error", onError);
    server.listen(port, HOST, () => {
      server.off("error", onError);
      resolve(true);
    });
  });

/**
 * Takes the first free port, so the consoles of several projects can be open at once. Not two for the same
 * project, which would run every task twice: when both start at the same moment, the second one finds the
 * first on the way, because they try the same ports.
 */
export const listen = async (server: Server, wanted?: number) => {
  for (let port = wanted ?? FIRST_PORT; port <= (wanted ?? LAST_PORT); port += 1) {
    if (await tryPort(server, port)) {
      writeJson(FILE, { port });
      return { port, isNew: true };
    }
    if (await isOwnConsole(port)) return { port, isNew: false };
  }
  throw new Error(
    wanted ? `Port ${wanted} is in use.` : `Ports ${FIRST_PORT} to ${LAST_PORT} are all in use.`,
  );
};
