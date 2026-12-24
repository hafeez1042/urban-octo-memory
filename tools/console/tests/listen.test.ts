import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createRepository } from "./helpers/startConsole.ts";

const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "consoles-")));
const started: ChildProcess[] = [];
afterAll(async () => {
  await Promise.all(
    started.map((child) => {
      const ended = new Promise((resolve) => child.once("exit", resolve));
      return child.kill() ? ended : null;
    }),
  );
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

/** Starts the console of a project the way `pnpm console` does, and returns the first line it prints. */
const open = (project: string, port = "") =>
  new Promise<string>((resolve) => {
    const root = path.join(home, project);
    if (!fs.existsSync(root)) createRepository(root);
    // An empty port means none was asked for.
    const env = { ...process.env, CONSOLE_ROOT: root, CONSOLE_PORT: port };
    const child = spawn(process.execPath, [path.resolve(import.meta.dirname, "../server/main.ts")], { env });
    started.push(child);
    child.stdout.setEncoding("utf8").once("data", (text: string) => resolve(text.trim()));
    child.stderr.setEncoding("utf8").once("data", resolve);
  });

const portOf = (text: string) => /http:\/\/localhost:(\d+)$/.exec(text)?.[1] ?? "";

describe("opening consoles", () => {
  it("gives every project its own port, and never opens one project twice", async () => {
    const first = await open("first");
    expect(first).toMatch(/^Console ready at/);
    const second = await open("second");
    expect(second).toMatch(/^Console ready at/);
    expect(portOf(second)).not.toBe(portOf(first));

    expect(await open("first")).toBe(`The console is already open at http://localhost:${portOf(first)}`);
    expect(await open("third", portOf(first))).toContain(`Port ${portOf(first)} is in use.`);
  });
});
