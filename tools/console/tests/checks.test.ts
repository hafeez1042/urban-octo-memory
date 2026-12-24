import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ITask } from "../shared/types.ts";
import { startConsole, waitUntil, type IConsole } from "./helpers/startConsole.ts";

const PASSES = "node -e 0";

let app: IConsole;
beforeAll(async () => {
  app = await startConsole();
});
afterAll(() => app.stop());
beforeEach(() => app.call("PATCH", "/settings", { parallel: 2, checks: [PASSES] }));

const create = async (title: string) => (await app.call<ITask>("POST", "/tasks", { title, prompt: "" })).body;
const act = (id: string, action: string) => app.call("POST", `/tasks/${id}/${action}`, {});
const stagesOf = (task: ITask) => task.runs.map((run) => `${run.stage}:${run.status}`);
const logOf = async (id: string) =>
  (await app.readTask(id)).log.map(({ run, kind, text }) => [run, kind, text]);
const ALL_PASSED = ["build:passed", "review:passed", "test:passed"];

describe("a commit", () => {
  it("that the project refuses is a failed test, which Claude fixes", async () => {
    app.setHook("pre-commit", "grep -q blue work.txt || { echo 'use the word blue'; exit 1; }");
    const { id } = await create("Paint it");
    const task = await app.waitFor(id, "done");
    app.removeHook("pre-commit");
    expect(stagesOf(task)).toEqual([
      "build:passed",
      "review:passed",
      "test:failed",
      "fix:passed",
      "review:passed",
      "test:passed",
    ]);
    const command = `git commit -m "feat(${id.toLowerCase()}): paint it"`;
    expect((await logOf(id)).filter(([run]) => run === 2)).toEqual([
      [2, "command", PASSES],
      [2, "command", command],
      [2, "output", "use the word blue"],
    ]);
    const fix = app.claudeCalls().find(({ prompt }) => prompt.startsWith("Fix this"));
    expect(fix?.prompt).toContain(`\`${command}\` failed:\nuse the word blue`);
    expect(app.git("rev-list", "--count", `main..${task.branch}`)).toBe("1");
  });

  it("that git itself cannot make is for the person, and costs no fixes", async () => {
    app.git("config", "commit.gpgSign", "true");
    app.git("config", "gpg.format", "openpgp");
    app.git("config", "gpg.program", "no-such-program");
    const { id } = await create("Unsigned");
    const task = await app.waitFor(id, "needs_you");
    expect(task.blocker?.message).toMatch(/^git commit failed: /);
    expect(stagesOf(task)).toEqual(["build:passed", "review:passed", "test:failed"]);
    app.git("config", "commit.gpgSign", "false");
    await act(id, "resume");
    expect(stagesOf(await app.waitFor(id, "done")).slice(3)).toEqual(["review:passed", "test:passed"]);
  });

  it("that takes forever can be stopped", async () => {
    await app.call("PATCH", "/settings", { parallel: 1 });
    const mark = path.join(app.home, "hook-runs");
    app.setHook(
      "pre-commit",
      `: > '${mark.replaceAll("\\", "/")}'\nexec node -e 'setInterval(() => {}, 1000)'`,
    );
    const first = await create("Waits for a passphrase");
    const second = await create("Next in line");
    await waitUntil("the hook runs", () => fs.existsSync(mark));
    app.removeHook("pre-commit");
    await act(first.id, "stop");
    expect(stagesOf(await app.waitFor(first.id, "stopped")).at(-1)).toBe("test:stopped");
    await app.waitFor(second.id, "done");
  });
});

describe("the tests of several tasks", () => {
  /** Fails when it runs twice at once, as two servers on one port would. */
  const alone = (ms: number) => {
    const folder = JSON.stringify(path.join(app.home, "in-use")).replaceAll('"', "'");
    const file = path.join(app.home, `alone-${ms}.cjs`);
    fs.writeFileSync(
      file,
      `const fs = require("fs"); fs.mkdirSync(${folder}); setTimeout(() => fs.rmdirSync(${folder}), ${ms});`,
    );
    return `node "${file}"`;
  };
  const WAITING = "Waiting for the tests of another task";
  const isWaiting = async (id: string) => (await logOf(id)).some(([, , text]) => text === WAITING);

  it("take turns, and say so", async () => {
    await app.call("PATCH", "/settings", { checks: [alone(1500)] });
    const tasks = await Promise.all(["One", "Two"].map(create));
    for (const { id } of tasks) expect(stagesOf(await app.waitFor(id, "done"))).toEqual(ALL_PASSED);
    const waited = await Promise.all(tasks.map(({ id }) => isWaiting(id)));
    expect(waited.sort()).toEqual([false, true]);
  });

  it("can be stopped while they wait", async () => {
    await app.call("PATCH", "/settings", { checks: [alone(6000)] });
    const tasks = await Promise.all(["Three", "Four"].map(create));
    const waiting = await waitUntil("one waits", async () => {
      for (const task of tasks) if (await isWaiting(task.id)) return task;
    });
    await act(waiting.id, "stop");
    expect(stagesOf(await app.waitFor(waiting.id, "stopped")).at(-1)).toBe("test:stopped");
    const other = tasks.find((task) => task !== waiting) as ITask;
    expect((await app.readTask(other.id)).task.status).toBe("running");
    expect(stagesOf(await app.waitFor(other.id, "done"))).toEqual(ALL_PASSED);
  });

  it("get the same port as the Claude that works on the task", async () => {
    const write = "require('fs').writeFileSync('port.txt', process.env.E2E_PORT)";
    await app.call("PATCH", "/settings", { checks: [`node -e "${write}"`] });
    const { branch, worktree } = await app.waitFor((await create("Ports")).id, "done");
    const [build] = app.claudeCalls().filter((call) => call.cwd === worktree);
    expect(Number(build?.port)).toBeGreaterThan(0);
    expect(app.git("show", `${branch}:port.txt`)).toBe(build?.port);
  });
});
