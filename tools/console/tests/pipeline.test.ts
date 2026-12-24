import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { toReadRule } from "../server/claude.ts";
import type { ITask } from "../shared/types.ts";
import { startConsole, waitUntil, type IConsole } from "./helpers/startConsole.ts";

const IS_GOOD = `node -e "process.exit(require('fs').readFileSync('work.txt','utf8').includes('good')?0:1)"`;
const FAILS = `node -e "console.log('tests are red');process.exit(1)"`;
const PASSES = "node -e 0";

let app: IConsole;
beforeAll(async () => {
  app = await startConsole();
});
afterAll(() => app.stop());
beforeEach(() => app.call("PATCH", "/settings", { parallel: 2, checks: [IS_GOOD] }));

const create = async (title: string, prompt = "") =>
  (await app.call<ITask>("POST", "/tasks", { title, prompt })).body;
const resume = (id: string, text?: string) => app.call("POST", `/tasks/${id}/resume`, { text });
const stagesOf = (task: ITask) => task.runs.map((run) => `${run.stage}:${run.status}`);
const callsOf = (task: ITask) => app.claudeCalls().filter((call) => call.cwd === task.worktree);

describe("a task", () => {
  it("is built, reviewed, tested and committed on its own branch", async () => {
    const { id } = await create("Add greeting", "Say hello");
    const task = await app.waitFor(id, "done");
    expect(stagesOf(task)).toEqual(["build:passed", "review:passed", "test:passed"]);
    expect(app.git("show", `${task.branch}:work.txt`)).toBe("good");
    expect(app.git("log", "-1", "--format=%s", task.branch)).toBe("feat(c-001): add greeting");
    expect(fs.existsSync(path.join(app.root, "work.txt"))).toBe(false);
    expect(app.git("status", "--porcelain")).toBe("");

    const { log } = await app.readTask(id);
    expect(log.map(({ run, kind, text }) => [run, kind, text])).toEqual([
      [0, "you", "Say hello"],
      [0, "step", "Bash: Look around"],
      [0, "text", "I wrote `work.txt`."],
      [1, "step", "Bash: Look around"],
      [1, "text", "Nothing to fix."],
      [2, "command", IS_GOOD],
    ]);
  });

  it("is built by one conversation and reviewed by another that cannot change files", async () => {
    const { id } = await create("Two pairs of eyes", "Look twice");
    const task = await app.waitFor(id, "done");
    const [build, review] = callsOf(task);
    expect(build?.args).toEqual(expect.arrayContaining(["--session-id", task.sessionId, "acceptEdits"]));
    expect(build?.prompt).toMatch(/^Task: Two pairs of eyes\n\nLook twice\n\nDo this task\./);
    expect(review?.args).toContain("--no-session-persistence");
    expect(review?.args).not.toContain("acceptEdits");
    expect(review?.prompt).toContain("Look twice");

    // The person's own folder shares the stash, and the console does the rest.
    const git = ["commit", "push", "switch", "stash"].map((command) => `Bash(git ${command} *)`);
    const token = toReadRule(path.join(app.root, ".pm/console/settings.json"));
    const deniedTo = (args: string[] = []) => args[args.indexOf("--disallowedTools") + 1]?.split(",");
    expect(deniedTo(build?.args)).toEqual([...git, token]);
    expect(deniedTo(review?.args)).toEqual(["Edit", "Write", "NotebookEdit", ...git, token]);
  });

  it("is fixed after a failed review, then reviewed and tested again", async () => {
    const { id } = await create("start bad");
    const task = await app.waitFor(id, "done");
    expect(stagesOf(task)).toEqual([
      "build:passed",
      "review:failed",
      "fix:passed",
      "review:passed",
      "test:passed",
    ]);
    expect(callsOf(task)[2]?.prompt).toContain("Fix this, at its cause:\n\n- `work.txt:1` is bad");
    expect(callsOf(task)[2]?.args).toEqual(expect.arrayContaining(["--resume", task.sessionId]));
  });

  it("asks for help after three failed fixes, and failing work is never committed", async () => {
    await app.call("PATCH", "/settings", { checks: [PASSES, FAILS, PASSES] });
    const { id } = await create("Never green");
    const task = await app.waitFor(id, "needs_you");
    expect(task.blocker).toEqual({ message: "The tests still fail after 3 fixes.", isQuestion: false });
    expect(task.runs.filter((run) => run.stage === "fix")).toHaveLength(3);
    expect(app.git("rev-parse", task.branch)).toBe(app.git("rev-parse", "main"));
    const { log } = await app.readTask(id);
    const last = log.filter((entry) => entry.run === task.runs.length - 1);
    expect(last.map((entry) => entry.text)).toEqual([PASSES, FAILS, "tests are red"]);

    await app.call("PATCH", "/settings", { checks: [PASSES] });
    expect((await resume(id, "The test was wrong")).status).toBe(200);
    const done = await app.waitFor(id, "done");
    expect(stagesOf(done).slice(-3)).toEqual(["fix:passed", "review:passed", "test:passed"]);
    // The reviewer judges against everything that was asked, also later on.
    expect(callsOf(done).at(-1)?.prompt).toContain("The test was wrong");
  });

  it("asks a question, and goes on with the answer in the same conversation", async () => {
    const { id } = await create("Paint", "ask me first");
    const task = await app.waitFor(id, "needs_you");
    expect(task.blocker).toEqual({ message: "Which colour?", isQuestion: true });
    expect(stagesOf(task)).toEqual(["build:stopped"]);
    expect((await app.readTask(id)).log.at(-1)?.text).toBe("I am not sure.\n\nWhich colour?");

    expect((await resume(id)).body.message).toBe("Answer the question first.");
    await resume(id, "use blue");
    const done = await app.waitFor(id, "done");
    expect(callsOf(done)[1]?.args).toEqual(expect.arrayContaining(["--resume", done.sessionId]));
    expect(callsOf(done)[1]?.prompt).toMatch(/^The person says:\nuse blue\n\nContinue the task\./);
    // The reviewer did not hear the question.
    expect(callsOf(done)[2]?.prompt).toContain("Question: Which colour?\nAnswer: use blue");
  });

  it("asks also when Claude went on after the question", async () => {
    const { id } = await create("Paint in two parts", "ask me first");
    expect((await app.waitFor(id, "needs_you")).blocker).toEqual({
      message: "Which colour?",
      isQuestion: true,
    });
  });

  it("never passes a review that gives no verdict", async () => {
    const { id } = await create("forget the verdict");
    const task = await app.waitFor(id, "needs_you");
    expect(task.blocker?.message).toBe("The review still finds problems after 3 fixes.");
    expect(task.findings).toBe("Looks fine to me.");
    expect(app.git("rev-parse", task.branch)).toBe(app.git("rev-parse", "main"));
  });

  it("is never taken for a command of Claude Code", async () => {
    const { id } = await create("/clear is slow", "/help says nothing");
    const task = await app.waitFor(id, "done");
    await resume(id, "/compact");
    await waitUntil("it is done again", async () => (await app.readTask(id)).task.runs.length > 3);
    await app.waitFor(id, "done");
    for (const { prompt } of callsOf(task)) expect(prompt).not.toMatch(/^\s*\//);
  });

  it("can be changed after it is done", async () => {
    const { id } = await create("Finished");
    await app.waitFor(id, "done");
    expect((await resume(id)).body.message).toBe("Say what should change.");
    await resume(id, "make it shorter");
    const task = await waitUntil("it is done again", async () => {
      const { task: current } = await app.readTask(id);
      return current.status === "done" && current.runs.length > 3 && current;
    });
    expect(stagesOf(task).slice(3)).toEqual(["fix:passed", "review:passed", "test:passed"]);
    expect(callsOf(task).at(-2)?.prompt).toMatch(/^The person says:\nmake it shorter/);
    expect(task.todo).toBeUndefined();
  });

  it("does not count as built when Claude was cut off after a first answer", async () => {
    const { id } = await create("be cut off");
    const task = await app.waitFor(id, "needs_you");
    expect(task.blocker?.message).toBe("Claude stopped: no reason was given");
    expect(stagesOf(task)).toEqual(["build:failed"]);
  });

  it("says why when Claude itself fails, and keeps what was asked", async () => {
    const { id } = await create("Fragile", "break down");
    const task = await app.waitFor(id, "needs_you");
    expect(task.blocker?.message).toBe("Claude stopped: Something broke");
    expect(stagesOf(task)).toEqual(["build:failed"]);
    await resume(id, "break down again");
    const again = await waitUntil("it failed again", async () => {
      const { task: current } = await app.readTask(id);
      return current.status === "needs_you" && current.runs.length === 2 && current;
    });
    expect(again.todo).toBe("break down again");
  });
});
