import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ITask } from "../shared/types.ts";
import { startConsole, waitUntil, type IConsole } from "./helpers/startConsole.ts";

const INSTALL = "npm ci --prefer-offline";

let app: IConsole;
/** While this file is there, installing packages takes forever. */
let brake: string;
/** And while this one is there, it fails. */
let damage: string;
beforeAll(async () => {
  app = await startConsole(({ root }) => {
    brake = path.join(path.dirname(root), "brake");
    damage = path.join(path.dirname(root), "damage");
    const script = `
      const { existsSync } = require("fs");
      while (existsSync(${JSON.stringify(brake)})) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
      if (existsSync(${JSON.stringify(damage)})) throw new Error("No such package");`;
    fs.writeFileSync(path.join(root, "wait.cjs"), script);
    const project = { name: "app", version: "1.0.0" };
    fs.writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ ...project, scripts: { preinstall: "node wait.cjs" } }),
    );
    fs.writeFileSync(
      path.join(root, "package-lock.json"),
      JSON.stringify({
        ...project,
        lockfileVersion: 3,
        requires: true,
        packages: { "": { ...project, hasInstallScript: true } },
      }),
    );
  });
  app.git("add", "-A");
  app.git("commit", "-qm", "packages");
});
afterAll(() => app.stop());
beforeEach(() => app.call("PATCH", "/settings", { parallel: 1, checks: ["node -e 0"] }));

const create = async (title: string) => (await app.call<ITask>("POST", "/tasks", { title, prompt: "" })).body;
const act = (id: string, action: string, body = {}) => app.call("POST", `/tasks/${id}/${action}`, body);
const remove = (id: string) => app.call("DELETE", `/tasks/${id}`);
const commandsOf = async (id: string) =>
  (await app.readTask(id)).log.filter(({ kind }) => kind === "command").map(({ text }) => text);
const known = () => app.git("worktree", "list", "--porcelain");

describe("the folder of a task", () => {
  it("starts from the branch that was checked out when the task was made", async () => {
    const slow = await create("be slow first");
    const waiting = await create("Waits its turn");
    app.git("checkout", "-qb", "other");
    app.git("commit", "-qm", "not for this task", "--allow-empty");
    await act(slow.id, "stop");
    const { branch } = await app.waitFor(waiting.id, "done");
    expect(app.git("merge-base", branch, "other")).toBe(app.git("rev-parse", "main"));
    app.git("checkout", "-q", "main");
    app.git("branch", "-D", "other");
  });

  it("goes away with everything in it, and other folders stay", async () => {
    // One of the person's own, on a drive that is not connected now.
    const own = path.join(app.home, "own");
    app.git("worktree", "add", "-q", own);
    fs.renameSync(own, `${own}-away`);

    const task = await create("Leaves files behind");
    await app.waitFor(task.id, "done");
    fs.writeFileSync(path.join(task.worktree, "unsaved.txt"), "x");
    expect((await remove(task.id)).status).toBe(200);
    expect(fs.existsSync(task.worktree)).toBe(false);
    expect(known()).not.toContain(task.id);
    expect(known()).toMatch(/\/own\n/);
  });

  it("is made again when it was removed by hand", async () => {
    const { id, worktree } = await create("Lost folder");
    await app.waitFor(id, "done");
    fs.rmSync(worktree, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    await act(id, "resume", { text: "Once more" });
    await waitUntil("it is back", () => fs.existsSync(path.join(worktree, "work.txt")));
    await app.waitFor(id, "done");
    expect((await commandsOf(id)).filter((command) => command === INSTALL)).toHaveLength(2);
  });

  it.skipIf(process.platform === "win32")(
    "is made again when everything was killed halfway, and can also be deleted then",
    async () => {
      fs.writeFileSync(path.join(app.root, ".gitattributes"), "*.big filter=slow\n");
      fs.writeFileSync(path.join(app.root, "a.big"), "x\n");
      app.git("config", "filter.slow.clean", "cat");
      app.git("config", "filter.slow.smudge", "sleep 60; cat");
      app.git("add", "-A");
      app.git("commit", "-qm", "big file");
      const { id, worktree } = await create("Power failure");
      await waitUntil("git makes the folder", () => fs.existsSync(`${worktree}.new`));
      const processes = execSync("ps -A -o pid=,args=", { encoding: "utf8" }).split("\n");
      const pids = processes
        .filter((line) => line.includes(`${worktree}.new`))
        .map((line) => parseInt(line, 10));
      expect(pids).not.toEqual([]);
      await app.close("SIGKILL");
      for (const pid of pids) process.kill(pid, "SIGKILL");
      app.git("config", "filter.slow.smudge", "cat");
      expect(known()).toContain(`${id}.new\nHEAD`);

      await app.open();
      await app.waitFor(id, "needs_you");
      await act(id, "resume");
      await app.waitFor(id, "done");
      expect(known()).not.toContain(`${id}.new`);
      expect((await remove(id)).status).toBe(200);
      expect(known()).not.toContain(id);
    },
  );

  it("is not shared by tasks with the same title", async () => {
    const [first, second] = [await create("Same"), await create("Same")];
    expect(second.worktree).not.toBe(first.worktree);
    expect(second.branch).not.toBe(first.branch);
    await app.waitFor(second.id, "done");
  });
});

describe("the packages of a task", () => {
  it("are installed once, and again when that was cut short", async () => {
    fs.writeFileSync(brake, "");
    const { id } = await create("Needs packages");
    await waitUntil("it installs", async () => (await commandsOf(id)).includes(INSTALL));
    await act(id, "stop");
    await app.waitFor(id, "stopped");
    fs.rmSync(brake);
    await act(id, "resume");
    const { runs } = await app.waitFor(id, "done");
    expect(runs.map((run) => `${run.stage}:${run.status}`)).toEqual([
      "build:stopped",
      "build:passed",
      "review:passed",
      "test:passed",
    ]);
    expect(await commandsOf(id)).toEqual([INSTALL, INSTALL, "node -e 0"]);
  });

  it("are needed: without them nothing starts, and the page says why", async () => {
    fs.writeFileSync(damage, "");
    const { id, worktree } = await create("Broken registry");
    const task = await app.waitFor(id, "needs_you");
    expect(task.blocker?.message).toBe("Installing the packages failed.");
    expect(task.runs.map((run) => `${run.stage}:${run.status}`)).toEqual(["build:failed"]);
    expect((await app.readTask(id)).log.at(-1)).toMatchObject({ kind: "output" });
    expect((await app.readTask(id)).log.at(-1)?.text).toContain("No such package");
    expect(app.claudeCalls().some((call) => call.cwd === worktree)).toBe(false);
    fs.rmSync(damage);
    await act(id, "resume");
    await app.waitFor(id, "done");
  });
});

describe("the ports of a task", () => {
  it("are its own, also when several run at once", async () => {
    await app.call("PATCH", "/settings", { parallel: 3 });
    const before = app.claudeCalls().length;
    const tasks = await Promise.all(["be slow a", "be slow b", "be slow c"].map(create));
    const calls = await waitUntil("all work", () => {
      const latest = app.claudeCalls().slice(before);
      return latest.length === 3 && latest;
    });
    const ports = calls.map(({ port }) => Number(port));
    expect(new Set(ports).size).toBe(3);
    for (const port of ports) expect(port % 10).toBe(0);
    for (const { id } of tasks) await act(id, "stop");
    for (const { id } of tasks) await app.waitFor(id, "stopped");
  });
});
