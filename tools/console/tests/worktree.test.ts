import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ITask } from "../shared/types.ts";
import { startConsole, waitUntil, type IConsole } from "./helpers/startConsole.ts";

const INSTALL = "npm ci --prefer-offline";

let app: IConsole;
/** While this file is there, installing packages takes forever. */
let brake: string;
beforeAll(async () => {
  app = await startConsole(({ root }) => {
    brake = path.join(path.dirname(root), "brake");
    const wait = `while (require("fs").existsSync(${JSON.stringify(brake)})) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)`;
    fs.writeFileSync(path.join(root, "wait.cjs"), wait);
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
