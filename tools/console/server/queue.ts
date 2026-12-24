import type { ITask } from "../shared/types.ts";
import { Question, UsageLimit, UserError } from "./errors.ts";
import { removeWorktree } from "./git.ts";
import { Pipeline } from "./pipeline.ts";
import { getSettings } from "./settings.ts";
import { deleteTask, getTask, isActive, listTasks, updateTask } from "./tasks.ts";

const active = new Map<string, AbortController>();
/** Tasks whose folder is being deleted, which takes a while. */
const leaving = new Set<string>();

const settle = (id: string, error: unknown, isStopped: boolean) => {
  if (isStopped) return updateTask(id, { status: "stopped" });
  if (error instanceof UsageLimit)
    return updateTask(id, { status: "queued", waitUntil: error.until.toISOString() });
  const message = error instanceof Error ? error.message : String(error);
  return updateTask(id, { status: "needs_you", blocker: { message, isQuestion: error instanceof Question } });
};

const execute = async (id: string, controller: AbortController) => {
  try {
    updateTask(id, { status: "running", blocker: undefined, waitUntil: undefined });
    await new Pipeline(id, controller.signal).execute();
    updateTask(id, { status: "done" });
  } catch (error) {
    settle(id, error, controller.signal.aborted);
  } finally {
    active.delete(id);
    startNext();
  }
};

/** Fills free slots with the oldest tasks that may start. Also called every so often, for those that wait. */
export const startNext = () => {
  const now = new Date().toISOString();
  const ready = listTasks()
    .filter((task) => task.status === "queued" && (task.waitUntil ?? "") <= now)
    .reverse();
  for (const { id } of ready.slice(0, Math.max(0, getSettings().parallel - active.size))) {
    const controller = new AbortController();
    active.set(id, controller);
    void execute(id, controller);
  }
};

export const stopTask = (id: string) => {
  if (getTask(id).status === "queued") updateTask(id, { status: "stopped", waitUntil: undefined });
  active.get(id)?.abort(new Error("Stopped"));
};

/** The answer alone says little to a reviewer, who did not hear the question. */
const quoteQuestion = ({ blocker }: ITask, text: string) =>
  blocker?.isQuestion ? `Question: ${blocker.message}\nAnswer: ${text}` : text;

export const resumeTask = (id: string, text?: string) => {
  const task = getTask(id);
  if (leaving.has(id)) throw new UserError("This task is being deleted.", 409);
  if (isActive(task)) throw new UserError("This task is already running.", 409);
  if (!text && task.status === "done") throw new UserError("Say what should change.");
  if (!text && task.blocker?.isQuestion) throw new UserError("Answer the question first.");
  updateTask(id, {
    status: "queued",
    blocker: undefined,
    // Kept until it is dealt with, so nothing the person said is lost when a run is cut short.
    todo: [task.todo, text].filter(Boolean).join("\n\n") || undefined,
    followUps: text ? [...task.followUps, quoteQuestion(task, text)] : task.followUps,
  });
  startNext();
};

/** Removes the task and its folder. The branch stays, so committed work is never lost. */
export const removeTask = async (id: string) => {
  const { worktree, status } = getTask(id);
  if (active.has(id)) throw new UserError("Stop the task first.", 409);
  leaving.add(id);
  try {
    // Off the queue first, so it cannot start while its folder is being removed.
    if (status === "queued") updateTask(id, { status: "stopped" });
    await removeWorktree(worktree);
    deleteTask(id);
  } finally {
    leaving.delete(id);
  }
};
