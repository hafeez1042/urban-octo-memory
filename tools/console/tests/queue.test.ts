import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ITask } from "../shared/types.ts";
import { isAlive, sleep, startConsole, waitUntil, type IConsole } from "./helpers/startConsole.ts";

const IS_WINDOWS = process.platform === "win32";

let app: IConsole;
beforeAll(async () => {
  app = await startConsole();
});
afterAll(() => app.stop());
beforeEach(() => app.call("PATCH", "/settings", { parallel: 2, checks: ["node -e 0"] }));

const create = async (title: string) => (await app.call<ITask>("POST", "/tasks", { title, prompt: "" })).body;
const stop = (id: string) => app.call("POST", `/tasks/${id}/stop`);
const remove = (id: string) => app.call("DELETE", `/tasks/${id}`);

const claudeOf = (task: ITask) =>
  waitUntil(`Claude works on ${task.id}`, () => app.claudeCalls().find((call) => call.cwd === task.worktree));

describe("the queue", () => {
  it("runs up to the limit side by side, and stops and deletes on request", async () => {
    const first = await create("be slow 1");
    const second = await create("be slow 2");
    const third = await create("be slow 3");
    const { pid } = await claudeOf(first);
    await claudeOf(second);
    expect((await app.readTask(third.id)).task.status).toBe("queued");
    expect((await remove(first.id)).status).toBe(409);
    expect((await app.call("POST", `/tasks/${first.id}/resume`, {})).status).toBe(409);

    await stop(first.id);
    const stopped = await app.waitFor(first.id, "stopped");
    expect(stopped.runs.map((run) => run.status)).toEqual(["stopped"]);
    await waitUntil("Claude ended", () => !isAlive(pid));
    await app.waitFor(third.id, "running");

    expect((await remove(first.id)).status).toBe(200);
    expect(fs.existsSync(first.worktree)).toBe(false);
    expect((await app.call("GET", `/tasks/${first.id}`)).status).toBe(404);

    for (const { id } of [second, third]) {
      await stop(id);
      await app.waitFor(id, "stopped");
    }
  });

  it("does not start a task again while it is being deleted", async () => {
    const { id } = await create("Come and go");
    await app.waitFor(id, "done");
    const answers = await Promise.all([
      remove(id),
      app.call("POST", `/tasks/${id}/resume`, { text: "More" }),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  it("treats a note without words as none", async () => {
    const { id } = await create("be slow with words");
    await stop(id);
    await app.waitFor(id, "stopped");
    expect((await app.call("POST", `/tasks/${id}/resume`, { text: "  " })).status).toBe(200);
    expect((await app.readTask(id)).task.followUps).toEqual([]);
    await stop(id);
    await app.waitFor(id, "stopped");
  });

  it("keeps working when the log cannot be written", async () => {
    const logs = path.join(app.root, ".pm/console/logs");
    fs.rmSync(logs, { recursive: true, force: true });
    fs.writeFileSync(logs, "in the way");
    const { id } = await create("Quiet");
    await app.waitFor(id, "done");
    fs.rmSync(logs);
  });

  it("keeps running when tasks cannot be saved, and saves them later", async () => {
    const file = path.join(app.root, ".pm/console/tasks.json");
    const { id } = await create("take a moment");
    await claudeOf((await app.readTask(id)).task);
    fs.rmSync(file);
    fs.mkdirSync(path.join(file, "in the way"), { recursive: true });
    await waitUntil("it cannot go on", async () => {
      const { task } = await app.readTask(id);
      return task.status !== "running" || task.runs.length > 1;
    });
    fs.rmSync(file, { recursive: true });
    const next = await create("Afterwards");
    await app.waitFor(next.id, "done");
    const saved = JSON.parse(fs.readFileSync(file, "utf8")) as ITask[];
    expect(saved.map((task) => task.id)).toEqual(expect.arrayContaining([id, next.id]));
  });

  it("never starts a task that is being deleted, also when that has to wait", async () => {
    await app.call("PATCH", "/settings", { parallel: 1 });
    // Its folder takes a moment to make, and git does one thing at a time.
    fs.writeFileSync(path.join(app.root, ".gitattributes"), "*.big filter=slow\n");
    fs.writeFileSync(path.join(app.root, "a.big"), "x\n");
    app.git("config", "filter.slow.clean", "cat");
    app.git("config", "filter.slow.smudge", "sleep 2; cat");
    app.git("add", "-A");
    app.git("commit", "-qm", "big file");
    const first = await create("Slow to begin");
    const unwanted = await create("Never mind");
    await waitUntil("its folder is being made", () => fs.existsSync(`${first.worktree}.new`));
    // Only a complete folder has the right name.
    expect(fs.existsSync(first.worktree)).toBe(false);
    let isRemoved = false;
    const removing = remove(unwanted.id).finally(() => (isRemoved = true));
    await waitUntil(
      "it leaves the queue",
      async () => (await app.readTask(unwanted.id)).task.status !== "queued",
    );
    await app.call("PATCH", "/settings", { parallel: 2 });
    await sleep(500);
    expect(isRemoved && !fs.existsSync(first.worktree)).toBe(false);
    expect((await removing).status).toBe(200);
    app.git("config", "filter.slow.smudge", "cat");
    await app.waitFor(first.id, "done");
    expect(app.claudeCalls().some((call) => call.cwd === unwanted.worktree)).toBe(false);
  });

  it("never uses a number twice, so an old branch is never continued by accident", async () => {
    const old = await create("Old");
    await app.waitFor(old.id, "done");
    await remove(old.id);
    const next = await create("New");
    expect(Number(next.id.slice(2))).toBe(Number(old.id.slice(2)) + 1);
    expect(app.git("rev-parse", "--verify", old.branch)).not.toBe("");
    await app.waitFor(next.id, "done");
  });

  it("gives tasks that are created together different numbers, folders and branches", async () => {
    await app.call("PATCH", "/settings", { parallel: 6 });
    const tasks = await Promise.all(["a", "b", "c", "d", "e"].map(create));
    expect(new Set(tasks.map((task) => task.id)).size).toBe(5);
    for (const { id } of tasks) await app.waitFor(id, "done");
  });

  it("waits for the usage limit and then goes on by itself", async () => {
    const now = Math.floor(Date.now() / 1000);
    app.setLimit(`Claude AI usage limit reached|${now + 3600}`);
    const { id } = await create("Patient");
    const waiting = await waitUntil("it waits", async () => {
      const { task } = await app.readTask(id);
      return task.waitUntil !== undefined && task;
    });
    expect(waiting.status).toBe("queued");
    expect(waiting.runs).toEqual([]);
    expect(Date.parse(waiting.waitUntil ?? "")).toBe((now + 3600 + 60) * 1000);

    // Not before its time, also not when something else makes the queue look.
    app.setLimit();
    await app.waitFor((await create("Other")).id, "done");
    expect((await app.readTask(id)).task.status).toBe("queued");

    await stop(id);
    const stopped = await app.waitFor(id, "stopped");
    expect(stopped.waitUntil).toBeUndefined();
    await app.call("POST", `/tasks/${id}/resume`, {});
    const { runs } = await app.waitFor(id, "done");
    expect(runs.map((run) => run.stage)).toEqual(["build", "review", "test"]);
    const said = (await app.readTask(id)).log.filter((entry) => entry.kind === "you");
    expect(said.map((entry) => entry.text)).toEqual(["Patient"]);
  });
});

describe("closing the console", () => {
  it("ends what it started, and the next start says so", async () => {
    const task = await create("be slow please");
    const { pid } = await claudeOf(task);
    const queued = await Promise.all(["be slow too", "waits its turn"].map(create));
    await claudeOf(queued[0] as ITask);
    await app.restart("SIGTERM");
    if (!IS_WINDOWS) await waitUntil("Claude ended", () => !isAlive(pid));

    const found = await app.waitFor(task.id, "needs_you");
    expect(found.blocker).toEqual({
      message: "The console was closed while this was running.",
      isQuestion: false,
    });
    expect(found.runs.map((run) => run.status)).toEqual(["stopped"]);
    // What had not started yet simply starts.
    await app.waitFor(queued[1]?.id ?? "", "done");

    await app.call("POST", `/tasks/${task.id}/resume`, { text: "Never mind the speed" });
    await app.waitFor(task.id, "done");
    const [first, second] = app.claudeCalls().filter((call) => call.cwd === task.worktree);
    expect(second?.args).toEqual(
      expect.arrayContaining(["--resume", first?.args[first.args.indexOf("--session-id") + 1]]),
    );
    expect(second?.prompt).toMatch(/^The person says:\nNever mind the speed\n\nContinue the task\./);
  });

  it.skipIf(IS_WINDOWS).each(["SIGINT", "SIGHUP"] as const)(
    "does the same after %s, also when it comes twice",
    async (signal) => {
      const task = await create("be slow once more");
      const { pid } = await claudeOf(task);
      // pnpm passes Ctrl+C on, and the terminal sends it to everyone by itself.
      await app.restart(signal, signal);
      expect(isAlive(pid)).toBe(false);
      await app.waitFor(task.id, "needs_you");
      expect((await remove(task.id)).status).toBe(200);
    },
  );

  it("works, and closes, also when its terminal is gone and it has a problem to print", async () => {
    app.loseTerminal();
    const file = path.join(app.root, ".pm/console/tasks.json");
    fs.rmSync(file, { force: true });
    fs.mkdirSync(path.join(file, "in the way"), { recursive: true });
    expect((await app.call("POST", "/tasks", { title: "Not saved", prompt: "" })).status).toBe(500);
    fs.rmSync(file, { recursive: true });
    const { id } = await create("Saved again");
    await app.waitFor(id, "done");
    await app.restart();
    expect((await app.readTask(id)).task.status).toBe("done");
  });

  it.skipIf(IS_WINDOWS)("ends what it started also when it breaks down itself", async () => {
    const fault = path.join(app.home, "fault.mjs");
    fs.writeFileSync(fault, 'process.on("SIGUSR2", () => { throw new Error("A mistake in the console"); });');
    vi.stubEnv("NODE_OPTIONS", `--import=${pathToFileURL(fault).href}`);
    await app.restart();
    vi.unstubAllEnvs();
    const { pid } = await claudeOf(await create("be slow and unlucky"));
    await app.restart("SIGUSR2");
    expect(isAlive(pid)).toBe(false);
  });

  it("survives a crash halfway a line of the log", async () => {
    const { id } = await create("Cut off");
    await app.waitFor(id, "done");
    fs.appendFileSync(path.join(app.root, ".pm/console/logs", `${id}.jsonl`), '\n{"at":"2026-01-01T00:0');
    await app.restart("SIGKILL");
    const { task, log } = await app.readTask(id);
    expect(task.status).toBe("done");
    expect(log.length).toBeGreaterThan(0);
    // The next line is whole again.
    await app.call("POST", `/tasks/${id}/resume`, { text: "Go on" });
    await waitUntil("it is written", async () =>
      (await app.readTask(id)).log.some(({ text }) => text === "Go on"),
    );
    await app.waitFor(id, "done");
  });
});
