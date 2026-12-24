import fs from "node:fs";
import path from "node:path";
import type { ILogEntry, ITask } from "../shared/types.ts";
import { printError, UserError } from "./errors.ts";
import { branchNumbers, currentBranch } from "./git.ts";
import { announce } from "./live.ts";
import { WORKTREES_DIR } from "./paths.ts";
import { dataFile, readJson, readJsonLines, writeJson } from "./store.ts";

const FILE = dataFile("tasks.json");
const VISIBLE_LOG_ENTRIES = 2000;
const SLUG_LENGTH = 40;

const tasks = new Map(readJson<ITask[]>(FILE, []).map((task) => [task.id, task]));

const save = () => {
  writeJson(FILE, [...tasks.values()]);
  announce("tasks");
};

const numberOf = (id: string) => Number(id.slice(2));

const slugify = (title: string) =>
  title
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .slice(0, SLUG_LENGTH)
    .replaceAll(/^-|-$/g, "");

export const isActive = (task: ITask) => task.status === "running" || task.status === "queued";

export const listTasks = () => [...tasks.values()].reverse();

export const getTask = (id: string) => {
  const task = tasks.get(id);
  if (!task) throw new UserError("Task not found", 404);
  return task;
};

export const createTask = async (input: {
  title: string;
  prompt: string;
  workItemId?: number;
}): Promise<ITask> => {
  const [used, base] = await Promise.all([branchNumbers(), currentBranch()]);
  // Nothing may wait between here and `set`, or two tasks could get the same number.
  const id = `C-${String(Math.max(0, ...used, ...[...tasks.keys()].map(numberOf)) + 1).padStart(3, "0")}`;
  const task: ITask = {
    id,
    ...input,
    status: "queued",
    runs: [],
    followUps: [],
    branch: `task/${[id.toLowerCase(), slugify(input.title)].filter(Boolean).join("-")}`,
    base: base || undefined,
    worktree: path.join(WORKTREES_DIR, id),
    createdAt: new Date().toISOString(),
  };
  tasks.set(id, task);
  save();
  return task;
};

export const updateTask = (id: string, change: Partial<ITask>) => {
  tasks.set(id, { ...getTask(id), ...change });
  save();
};

const logFile = (id: string) => dataFile("logs", `${id}.jsonl`);

export const deleteTask = (id: string) => {
  tasks.delete(id);
  fs.rmSync(logFile(id), { force: true });
  save();
};

/** Adds a line to the run that is going on. The work itself goes on when that is not possible. */
export const appendLog = (id: string, kind: ILogEntry["kind"], text: string) => {
  const entry: ILogEntry = { at: new Date().toISOString(), run: getTask(id).runs.length - 1, kind, text };
  try {
    fs.mkdirSync(dataFile("logs"), { recursive: true });
    // Starts on a new line, because a crash may have cut off the one before.
    fs.appendFileSync(logFile(id), `\n${JSON.stringify(entry)}`);
  } catch (error) {
    printError(error);
  }
  announce("tasks");
};

export const readLog = (id: string) => readJsonLines<ILogEntry>(logFile(id)).slice(-VISIBLE_LOG_ENTRIES);

/** Nothing survives a restart, so a task that was running needs a decision. */
export const recoverTasks = () => {
  for (const task of tasks.values()) {
    if (task.status !== "running") continue;
    updateTask(task.id, {
      status: "needs_you",
      blocker: { message: "The console was closed while this was running.", isQuestion: false },
      runs: task.runs.map((run) => (run.status === "running" ? { ...run, status: "stopped" } : run)),
    });
  }
};
