import fs from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { ILogEntry, ITask } from "../shared/types.ts";
import { UserError } from "./errors.ts";
import { announce } from "./live.ts";
import { WORKTREES_DIR } from "./paths.ts";
import { dataFile, readJson, writeJson } from "./store.ts";

const FILE = dataFile("tasks.json");
const VISIBLE_LOG_ENTRIES = 400;
const SLUG_LENGTH = 40;

const tasks = new Map(readJson<ITask[]>(FILE, []).map((task) => [task.id, task]));

const save = () => {
  writeJson(FILE, [...tasks.values()]);
  announce("tasks");
};

const nextId = () => {
  const numbers = [...tasks.keys()].map((id) => Number(id.slice(2)));
  return `C-${String(Math.max(0, ...numbers) + 1).padStart(3, "0")}`;
};

const slugify = (title: string) =>
  title.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-").slice(0, SLUG_LENGTH).replaceAll(/^-|-$/g, "");

export const listTasks = () => [...tasks.values()].reverse();

export const getTask = (id: string) => {
  const task = tasks.get(id);
  if (!task) throw new UserError("Task not found", 404);
  return task;
};

export const createTask = (input: { title: string; prompt: string; workItemId?: number }): ITask => {
  const id = nextId();
  const task: ITask = {
    id,
    ...input,
    status: "queued",
    runs: [],
    branch: `task/${[id.toLowerCase(), slugify(input.title)].filter(Boolean).join("-")}`,
    worktree: path.join(WORKTREES_DIR, id),
    sessionId: randomUUID(),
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

export const deleteTask = (id: string) => {
  tasks.delete(id);
  fs.rmSync(logFile(id), { force: true });
  save();
};

const logFile = (id: string) => dataFile("logs", `${id}.jsonl`);

export const appendLog = (id: string, entry: Omit<ILogEntry, "at">) => {
  fs.mkdirSync(dataFile("logs"), { recursive: true });
  fs.appendFileSync(logFile(id), `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
  announce("tasks");
};

export const readLog = (id: string): ILogEntry[] => {
  if (!fs.existsSync(logFile(id))) return [];
  const lines = fs.readFileSync(logFile(id), "utf8").trimEnd().split("\n");
  return lines.slice(-VISIBLE_LOG_ENTRIES).map((line) => JSON.parse(line) as ILogEntry);
};

/** Nothing survives a restart, so a task that was running needs a decision. */
export const recoverTasks = () => {
  for (const task of tasks.values()) {
    if (task.status !== "running") continue;
    updateTask(task.id, {
      status: "needs_you",
      reason: "The console was closed while this was running.",
      runs: task.runs.map((run) => (run.status === "running" ? { ...run, status: "failed" } : run)),
    });
  }
};
