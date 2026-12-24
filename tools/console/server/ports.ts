import { createServer, type Server } from "node:net";
import { UserError } from "./errors.ts";

const HOST = "127.0.0.1";
/** Below the ports that systems hand out by themselves. */
const FIRST = 4500;
const LAST = 5490;
/** A project's tests may need several servers, such as one per way to sign in. */
const PORTS_PER_TASK = 10;

const listenOn = (port: number) =>
  new Promise<Server | null>((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(null));
    server.listen(port, HOST, () => resolve(server));
  });

const close = (server: Server) => new Promise((resolve) => server.close(resolve));

const isFree = async (port: number) => {
  const server = await listenOn(port);
  if (server) await close(server);
  return server !== null;
};

/**
 * Tasks test their own web servers side by side, so each gets its own ten ports in a row. The last one
 * is kept busy for as long as the task runs, which consoles of other projects notice as well.
 */
export const reservePorts = async () => {
  for (let first = FIRST; first <= LAST; first += PORTS_PER_TASK) {
    const guard = await listenOn(first + PORTS_PER_TASK - 1);
    if (!guard) continue;
    // The next one is what most projects need besides the first.
    if ((await isFree(first)) && (await isFree(first + 1))) return { first, release: () => close(guard) };
    await close(guard);
  }
  throw new UserError(`All ports from ${FIRST} are in use.`);
};
