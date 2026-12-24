import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { handleApi, isLocalRequest } from "./api.ts";
import { findOpenConsole, listen } from "./listen.ts";
import { SECURITY_HEADERS, servePage } from "./page.ts";
import { stopAll } from "./process.ts";
import { startNext } from "./queue.ts";
import { recoverTasks } from "./tasks.ts";

/** Tasks that wait for a usage limit are looked at this often. */
const TICK_MS = 30_000;

const print = (text: string) => process.stdout.write(`${text}\n`);
const printError = (error: unknown) =>
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);

const openPort = await findOpenConsole();
if (openPort) {
  print(`The console is already open at http://localhost:${openPort}`);
  process.exit(0);
}

const server = createServer((request, response) => {
  if (!isLocalRequest(request, (server.address() as AddressInfo).port)) {
    response.writeHead(403).end();
    return;
  }
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
  if (!handleApi(request, response)) servePage(request, response);
});

const port = await listen(server, process.env.CONSOLE_PORT ? Number(process.env.CONSOLE_PORT) : undefined);

const shutdown = () => void stopAll().then(() => process.exit(0));
// SIGHUP: the terminal window was closed.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.once(signal, shutdown);
// One failure must not end the tasks that are running.
process.on("unhandledRejection", printError);

recoverTasks();
startNext();
setInterval(startNext, TICK_MS);
print(`Console ready at http://localhost:${port}`);
