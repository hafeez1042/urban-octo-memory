import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createRepository, installProgram } from "./helpers/startConsole.ts";

const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "consoles-")));
const program = installProgram(home);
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

const createProject = (name: string) => {
  const root = path.join(home, name);
  createRepository(root);
  return root;
};

/** Starts the console in a folder, and returns the first line it prints. */
const open = (folder: string, port = "") =>
  new Promise<string>((resolve) => {
    // An empty port means none was asked for.
    const child = spawn(process.execPath, [program], {
      cwd: folder,
      env: { ...process.env, CONSOLE_PORT: port },
    });
    started.push(child);
    child.stdout.setEncoding("utf8").once("data", (text: string) => resolve(text.trim()));
    child.stderr.setEncoding("utf8").once("data", resolve);
  });

const portOf = (text: string) => /http:\/\/localhost:(\d+)$/.exec(text)?.[1] ?? "";

describe("opening consoles", () => {
  it("gives every project its own port, and never opens one project twice", async () => {
    const project = createProject("one");
    const first = await open(project);
    expect(first).toMatch(/^Console ready at/);
    const second = await open(createProject("two"));
    expect(second).toMatch(/^Console ready at/);
    expect(portOf(second)).not.toBe(portOf(first));

    const folder = path.join(project, "src");
    fs.mkdirSync(folder);
    expect(await open(folder)).toBe(`The console is already open at http://localhost:${portOf(first)}`);
    expect(await open(createProject("three"), portOf(first))).toContain(`Port ${portOf(first)} is in use.`);
  });

  it("asks for a project when there is none", async () => {
    const folder = path.join(home, "nothing");
    fs.mkdirSync(folder);
    expect(await open(folder)).toBe("There is no git repository here. Open a project, or run: git init");
    expect(fs.readdirSync(folder)).toEqual([]);
  });
});
