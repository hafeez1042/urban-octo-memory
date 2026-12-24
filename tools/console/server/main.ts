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

const print = (text: string) => process.stdout.write(`${text}\n`);

if (!fs.existsSync(path.join(ROOT, ".git"))) {
  print("There is no git repository here. Open a project, or run: git init");
  process.exit(1);
}

const openPort = await findOpenConsole();
if (openPort) {
  print(`The console is already open at http://localhost:${openPort}`);
  process.exit(0);
}

hideDataFromGit();
const server = createServer((request, response) => {
  if (!isLocalRequest(request, (server.address() as AddressInfo).port)) {
    response.writeHead(403).end();
    return;
  }
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
  if (!handleApi(request, response)) servePage(request, response);
});

const port = await listen(server, process.env.CONSOLE_PORT ? Number(process.env.CONSOLE_PORT) : undefined);

let closing: Promise<void> | undefined;
const shutdown = (exitCode: number) => {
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
setInterval(startNext, TICK_MS);
print(`Console ready at http://localhost:${port}`);
