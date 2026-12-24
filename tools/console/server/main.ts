import { createServer } from "node:http";
import { handleApi, isLocalRequest } from "./api.ts";
import { SECURITY_HEADERS, servePage } from "./page.ts";
import { stopAll } from "./process.ts";
import { startNext } from "./queue.ts";
import { recoverTasks } from "./tasks.ts";

const DEFAULT_PORT = 4400;
const PORT = Number(process.env.CONSOLE_PORT ?? DEFAULT_PORT);
/** Loopback only: this server runs commands and has no sign-in. */
const HOST = "127.0.0.1";
/** Tasks that wait for a usage limit are looked at this often. */
const TICK_MS = 30_000;

const server = createServer((request, response) => {
  if (!isLocalRequest(request, PORT)) {
    response.writeHead(403).end();
    return;
  }
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
  if (!handleApi(request, response)) servePage(request, response);
});

const shutdown = () => void stopAll().then(() => process.exit(0));
// SIGHUP: the terminal window was closed.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.once(signal, shutdown);
// One failure must not end the tasks that are running.
process.on("unhandledRejection", (error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
});

server.once("error", (error: NodeJS.ErrnoException) => {
  const isTaken = error.code === "EADDRINUSE";
  process.stderr.write(isTaken ? `Port ${PORT} is in use. Set CONSOLE_PORT.\n` : `${error.message}\n`);
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  recoverTasks();
  startNext();
  setInterval(startNext, TICK_MS);
  process.stdout.write(`Console ready at http://localhost:${PORT}\n`);
});
