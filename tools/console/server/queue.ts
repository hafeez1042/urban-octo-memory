import { UserError } from "./errors.ts";
import { removeWorktree } from "./git.ts";
import { Pipeline } from "./pipeline.ts";
import { getSettings } from "./settings.ts";
import { deleteTask, getTask, listTasks, updateTask } from "./tasks.ts";

const active = new Map<string, AbortController>();

const execute = async (id: string, controller: AbortController) => {
  updateTask(id, { status: "running", reason: undefined });
  try {
    await new Pipeline(id, controller.signal).execute();
    updateTask(id, { status: "done", guidance: undefined });
  } catch (error) {
    if (controller.signal.aborted) updateTask(id, { status: "stopped" });
    else updateTask(id, { status: "needs_you", reason: error instanceof Error ? error.message : String(error) });
  } finally {
    active.delete(id);
    startNext();
  }
};

/** Fills free slots with the oldest queued tasks. */
export const startNext = () => {
  const queued = listTasks().filter((task) => task.status === "queued").reverse();
  for (const task of queued.slice(0, Math.max(0, getSettings().parallel - active.size))) {
    const controller = new AbortController();
    active.set(task.id, controller);
    void execute(task.id, controller);
  }
};

export const stopTask = (id: string) => {
  if (getTask(id).status === "queued") updateTask(id, { status: "stopped" });
  active.get(id)?.abort(new Error("Stopped"));
};

export const resumeTask = (id: string, guidance?: string) => {
  const { status } = getTask(id);
  if (status === "running" || status === "queued") throw new UserError("This task is already running.", 409);
  if (status === "done" && !guidance) throw new UserError("Say what should change.");
  updateTask(id, { status: "queued", guidance, reason: undefined });
  startNext();
};

/** Removes the task and its folder. The branch stays, so committed work is never lost. */
export const removeTask = async (id: string) => {
  if (active.has(id)) throw new UserError("Stop the task first.", 409);
  await removeWorktree(getTask(id).worktree);
  deleteTask(id);
};
