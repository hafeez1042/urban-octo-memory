import type { IStatusTone } from "@repo/ui/patterns/StatusBadge";
import type { ITask, ITaskStatus } from "../../../shared/types.ts";
import { formatUntil } from "./format";

export const TASK_STATUS: Record<ITaskStatus, { label: string; tone: IStatusTone }> = {
  needs_you: { label: "Needs you", tone: "warning" },
  running: { label: "In progress", tone: "info" },
  queued: { label: "Waiting", tone: "neutral" },
  stopped: { label: "Stopped", tone: "neutral" },
  done: { label: "Done", tone: "success" },
};

export interface ITaskGroup {
  label: string;
  tone: IStatusTone;
  tasks: ITask[];
}

export const waitingFor = ({ waitUntil }: ITask) =>
  waitUntil ? `Usage limit until ${formatUntil(waitUntil)}` : "Waiting";

export const finishedAt = (task: ITask) => task.runs.at(-1)?.finishedAt ?? task.createdAt;

/** What needs the person first, then what is moving, then the rest. Empty groups are left out. */
export const groupTasks = (tasks: ITask[]): ITaskGroup[] => {
  const having = (status: ITaskStatus) => tasks.filter((task) => task.status === status);
  // Newest first everywhere, except the queue: that is shown in the order it will start.
  const groups: [ITaskStatus, ITask[]][] = [
    ["needs_you", having("needs_you")],
    ["running", [...having("running"), ...having("queued").reverse()]],
    ["stopped", having("stopped")],
    ["done", having("done").sort((a, b) => finishedAt(b).localeCompare(finishedAt(a)))],
  ];
  return groups
    .filter(([, members]) => members.length > 0)
    .map(([status, members]) => ({ ...TASK_STATUS[status], tasks: members }));
};
