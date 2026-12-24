import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ILogEntry, ITask } from "../shared/types.ts";
import { sleep, startConsole, type IConsole } from "./helpers/startConsole.ts";

let app: IConsole;
beforeAll(async () => {
  app = await startConsole();
});
afterAll(() => app.stop());
beforeEach(() => app.call("PATCH", "/settings", { parallel: 2, checks: ["grep -q good work.txt"] }));

const create = async (title: string, prompt = "") =>
  (await app.call("POST", "/tasks", { title, prompt })).body as ITask;
const stagesOf = (task: ITask) => task.runs.map((run) => `${run.stage}:${run.status}`);

describe("task pipeline", () => {
  it("builds, reviews, tests and commits on the task's own branch", async () => {
    const { id } = await create("Add greeting");
    const task = await app.waitFor(id, "done");
    expect(stagesOf(task)).toEqual(["build:passed", "review:passed", "test:passed"]);
    expect(app.git("show", `${task.branch}:work.txt`)).toBe("good");
    expect(app.git("log", "-1", "--format=%s", task.branch)).toBe(`feat(${id}): Add greeting`);
    expect(fs.existsSync(path.join(app.root, "work.txt"))).toBe(false);
    expect(app.git("status", "--porcelain")).toBe("");

    const { log } = (await app.call("GET", `/tasks/${id}`)).body as { log: ILogEntry[] };
    expect(log.map((entry) => entry.text)).toContain("Bash: Look around");
  });

  it("fixes what the reviewer finds, then reviews and tests again", async () => {
    const { id } = await create("start bad");
    const task = await app.waitFor(id, "done");
    expect(stagesOf(task)).toEqual([
      "build:passed", "review:failed", "fix:passed", "review:passed", "test:passed",
    ]);
  });

  it("asks for help after three failed fixes, and never commits failing work", async () => {
    await app.call("PATCH", "/settings", { checks: ["echo tests are red && false"] });
    const { id } = await create("Never green");
    const task = await app.waitFor(id, "needs_you");
    expect(task.runs.filter((run) => run.stage === "fix")).toHaveLength(3);
    expect(task.reason).toContain("tests are red");
    expect(app.git("rev-parse", task.branch)).toBe(app.git("rev-parse", "main"));

    await app.call("PATCH", "/settings", { checks: ["true"] });
    await app.call("POST", `/tasks/${id}/resume`, {});
    await app.waitFor(id, "done");
  });

  it("stops for a question and continues with the answer", async () => {
    const { id } = await create("Paint", "ask me first");
    expect((await app.waitFor(id, "needs_you")).reason).toBe("Which colour?");
    await app.call("POST", `/tasks/${id}/resume`, { guidance: "use blue" });
    await app.waitFor(id, "done");
  });

  it("continues a finished task with a requested change", async () => {
    const { id } = await create("Finished");
    await app.waitFor(id, "done");
    expect((await app.call("POST", `/tasks/${id}/resume`, {})).status).toBe(400);
    await app.call("POST", `/tasks/${id}/resume`, { guidance: "make it shorter" });
    await sleep(100);
    expect(stagesOf(await app.waitFor(id, "done"))).toContain("fix:passed");
  });

  it("runs up to the limit side by side, and stops and deletes on request", async () => {
    const [first, second, third] = [await create("be slow 1"), await create("be slow 2"), await create("be slow 3")];
    await app.waitFor(first.id, "running");
    await app.waitFor(second.id, "running");
    await app.waitFor(third.id, "queued");
    expect((await app.call("DELETE", `/tasks/${first.id}`)).status).toBe(409);

    await app.call("POST", `/tasks/${first.id}/stop`);
    await app.waitFor(first.id, "stopped");
    await app.waitFor(third.id, "running");
    expect((await app.call("DELETE", `/tasks/${first.id}`)).status).toBe(200);
    expect(fs.existsSync(first.worktree)).toBe(false);

    await app.restart();
    expect((await app.waitFor(second.id, "needs_you")).reason).toContain("closed");
  });
});
