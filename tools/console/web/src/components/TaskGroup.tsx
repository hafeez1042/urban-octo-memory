import { cn } from "@repo/ui/lib/utils";
import { LoadMore } from "@repo/ui/patterns/Pagination";
import { StatusBadge } from "@repo/ui/patterns/StatusBadge";
import { useState } from "react";
import { Link } from "react-router";
import type { ITask } from "../../../shared/types.ts";
import { formatWhen } from "../lib/format";
import { finishedAt, waitingFor, type ITaskGroup } from "../lib/taskGroups";
import { Pipeline } from "./Pipeline";

const ROWS = 10;

const Progress = ({ task }: { task: ITask }) => {
  if (task.status === "queued") return <span className="text-sm text-muted-foreground">{waitingFor(task)}</span>;
  if (task.status !== "done") return <Pipeline runs={task.runs} />;
  return (
    <time dateTime={finishedAt(task)} className="text-sm text-muted-foreground tabular-nums">
      {formatWhen(finishedAt(task))}
    </time>
  );
};

const TaskRow = ({ task }: { task: ITask }) => (
  <li className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 hover:bg-muted/50">
    <Link
      to={`/tasks/${task.id}`}
      className={cn(
        "min-w-0 flex-1 truncate text-sm font-medium after:absolute after:inset-0",
        task.status !== "done" && "max-sm:basis-full",
      )}
    >
      {task.title}
    </Link>
    <Progress task={task} />
    {task.blocker && (
      <p className="line-clamp-2 w-full text-sm break-words text-muted-foreground">{task.blocker.message}</p>
    )}
  </li>
);

export const TaskGroup = ({ label, tone, tasks }: ITaskGroup) => {
  const [limit, setLimit] = useState(ROWS);
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 text-sm font-medium">
        <StatusBadge tone={tone}>{label}</StatusBadge>
        <span className="font-normal text-muted-foreground tabular-nums">{tasks.length}</span>
      </h2>
      <ul className="divide-y rounded-lg border">
        {tasks.slice(0, limit).map((task) => (
          <TaskRow key={task.id} task={task} />
        ))}
      </ul>
      <LoadMore
        hasMore={tasks.length > limit}
        isPending={false}
        onLoadMore={() => setLimit(limit + ROWS)}
      />
    </section>
  );
};
