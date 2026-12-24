import { describe, expect, it } from "vitest";
import type { IStage, IStageRun, ITask, ITaskStatus } from "../../shared/types.ts";
import { formatDuration, formatUntil, formatWhen } from "../src/lib/format";
import { pipelineOf } from "../src/lib/pipeline";
import { groupTasks, waitingFor } from "../src/lib/taskGroups";

const AT = "2026-06-10T10:00:00.000Z";
const run = (stage: IStage, status: IStageRun["status"], finishedAt = AT): IStageRun => ({
  stage,
  status,
  startedAt: AT,
  finishedAt,
});

describe("pipelineOf", () => {
  const read = (...runs: IStageRun[]) => pipelineOf(runs).map((step) => `${step.stage}:${step.status}`);

  it("shows the three stages before anything ran", () => {
    expect(read()).toEqual(["build:waiting", "review:waiting", "test:waiting"]);
  });

  it("shows Fix once it was needed, and forgets results from before it", () => {
    const runs = [
      run("build", "passed"),
      run("review", "passed"),
      run("test", "failed"),
      run("fix", "running"),
    ];
    expect(read(...runs)).toEqual(["build:passed", "fix:running", "review:waiting", "test:waiting"]);
  });

  it("shows the latest result and counts the fixes", () => {
    const runs = [
      run("build", "passed"),
      run("review", "failed"),
      run("fix", "passed"),
      run("review", "failed"),
      run("fix", "passed"),
      run("review", "passed"),
      run("test", "running"),
    ];
    expect(read(...runs)).toEqual(["build:passed", "fix:passed", "review:passed", "test:running"]);
    expect(pipelineOf(runs).find((step) => step.stage === "fix")?.count).toBe(2);
  });
});

describe("groupTasks", () => {
  const task = (id: string, status: ITaskStatus, runs: IStageRun[] = []) =>
    ({ id, status, runs, createdAt: AT }) as ITask;

  it("puts what needs the person first and leaves empty groups out", () => {
    // As the server sends them: newest first.
    const tasks = [
      task("6", "done", [run("test", "passed", "2026-06-10T11:00:00.000Z")]),
      task("5", "queued"),
      task("4", "queued"),
      task("3", "running"),
      task("2", "needs_you"),
      task("1", "done", [run("test", "passed", "2026-06-10T12:00:00.000Z")]),
    ];
    expect(groupTasks(tasks).map((group) => [group.label, group.tasks.map(({ id }) => id).join()])).toEqual([
      ["Needs you", "2"],
      ["In progress", "3,4,5"],
      ["Done", "1,6"],
    ]);
  });

  it("says what a waiting task waits for", () => {
    expect(waitingFor(task("1", "queued"))).toBe("Waiting");
    expect(waitingFor({ ...task("1", "queued"), waitUntil: AT })).toMatch(/^Usage limit until /);
  });
});

describe("dates", () => {
  const now = new Date(2026, 5, 10, 12, 0, 0);
  const time = (date: Date) => new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(date);

  it("are as short as they can be", () => {
    const today = new Date(2026, 5, 10, 9, 5);
    expect(formatWhen(today.toISOString(), now)).toBe(time(today));
    expect(formatWhen(new Date(2026, 5, 9, 9, 5).toISOString(), now)).not.toMatch(/:|2026/);
    expect(formatWhen(new Date(2025, 5, 9, 9, 5).toISOString(), now)).toMatch(/2025/);
  });

  it("name the day only when something is more than a day away", () => {
    const soon = new Date(2026, 5, 11, 3, 0);
    expect(formatUntil(soon.toISOString(), now)).toBe(time(soon));
    expect(formatUntil(new Date(2026, 5, 14, 15, 0).toISOString(), now)).toMatch(/14.*, /);
  });

  it("give durations in seconds, then minutes", () => {
    const took = (seconds: number) =>
      formatDuration(run("build", "passed", new Date(Date.parse(AT) + seconds * 1000).toISOString()));
    expect([took(4.4), took(59.9), took(150)]).toEqual(["4 s", "1 min", "3 min"]);
  });
});
