import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createRepository, installProgram, startConsole, waitUntil } from "./helpers/startConsole.ts";
import type { ITask } from "../shared/types.ts";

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

  it("opens a project once, also when it is started twice at the same moment", async () => {
    for (const name of ["four", "five", "six"]) {
      const project = createProject(name);
      const said = await Promise.all([open(project), open(project)]);
      const [port] = said.filter((text) => text.startsWith("Console ready at")).map(portOf);
      expect(said.sort()).toEqual([
        `Console ready at http://localhost:${port}`,
        `The console is already open at http://localhost:${port}`,
      ]);
    }
  });

  it("does not take the console of another project for its own", async () => {
    const other = await open(createProject("seven"));
    const project = createProject("eight");
    fs.mkdirSync(path.join(project, ".pm/console"), { recursive: true });
    fs.writeFileSync(
      path.join(project, ".pm/console/port.json"),
      JSON.stringify({ port: Number(portOf(other)) }),
    );
    expect(await open(project)).toMatch(/^Console ready at/);
  });

  it.skipIf(process.platform === "win32")("opens again while the last one is still closing", async () => {
    const app = await startConsole();
    const stubborn =
      "for (const s of ['SIGINT','SIGTERM']) process.on(s, () => {}); setInterval(() => {}, 1000)";
    await app.call("PATCH", "/settings", { checks: [`node -e "${stubborn}"`] });
    const { body } = await app.call<ITask>("POST", "/tasks", { title: "Holds on", prompt: "" });
    await waitUntil("it is tested", async () => (await app.readTask(body.id)).log.at(-1)?.kind === "command");
    const closing = app.close("SIGHUP");
    await app.open();
    expect((await app.readTask(body.id)).task.status).toBe("needs_you");
    await closing;
    expect((await app.call("GET", "/tasks")).status).toBe(200);
    await app.stop();
  });

  it("asks for a project when there is none", async () => {
    const folder = path.join(home, "nothing");
    fs.mkdirSync(folder);
    expect(await open(folder)).toBe("There is no git repository here. Open a project, or run: git init");
    expect(fs.readdirSync(folder)).toEqual([]);
  });
});
