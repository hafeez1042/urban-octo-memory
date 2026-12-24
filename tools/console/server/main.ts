#!/usr/bin/env node
import fs from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { handleApi, isLocalRequest } from "./api.ts";
import { printError } from "./errors.ts";
import { findOpenConsole, listen } from "./listen.ts";
import { SECURITY_HEADERS, servePage } from "./page.ts";
import { ROOT } from "./paths.ts";
import { stopAll } from "./process.ts";
import { startNext } from "./queue.ts";
import { hideDataFromGit } from "./store.ts";
import { recoverTasks } from "./tasks.ts";

/** Tasks that wait for a usage limit are looked at this often. */
const TICK_MS = 30_000;

/** The terminal can be gone while the console still runs, such as when only pnpm was ended. */
for (const output of [process.stdout, process.stderr]) output.on("error", () => undefined);
const print = (text: string) => process.stdout.write(`${text}\n`);

if (!fs.existsSync(path.join(ROOT, ".git"))) {
  print("There is no git repository here. Open a project, or run: git init");
  process.exit(1);
}

const leaveTo = (port: number) => {
  print(`The console is already open at http://localhost:${port}`);
  process.exit(0);
};
const openPort = await findOpenConsole();
if (openPort) leaveTo(openPort);

hideDataFromGit();
const server = createServer((request, response) => {
  if (!isLocalRequest(request, (server.address() as AddressInfo).port)) {
    response.writeHead(403).end();
    return;
  }
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
  if (!handleApi(request, response)) servePage(request, response);
});

const wanted = process.env.CONSOLE_PORT ? Number(process.env.CONSOLE_PORT) : undefined;
const { port, isNew } = await listen(server, wanted);
if (!isNew) leaveTo(port);

/** A file that cannot be read now, such as one that is being edited, is no reason to end what is running. */
const tick = () => {
  try {
    startNext();
  } catch (error) {
    printError(error);
  }
};
const ticking = setInterval(tick, TICK_MS);

let closing: Promise<void> | undefined;
const shutdown = (exitCode: number) => {
  // At once: ending the programs takes a while, and a console that is started meanwhile is the new one.
  clearInterval(ticking);
  server.close();
  server.closeAllConnections();
  closing ??= stopAll().then(() => process.exit(exitCode));
};
// SIGHUP: the terminal window was closed. Ctrl+C arrives twice when pnpm or npx passes it on as well.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => shutdown(0));
// One failure must not end the tasks that are running.
process.on("unhandledRejection", printError);
process.on("uncaughtException", (error) => {
  printError(error);
  shutdown(1);
});

recoverTasks();
startNext();
print(`Console ready at http://localhost:${port}`);
