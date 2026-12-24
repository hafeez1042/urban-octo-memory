import { LoadMore } from "@ui/patterns/Pagination";
import { StatusBadge, type IStatusTone } from "@ui/patterns/StatusBadge";
import { useState } from "react";
import type { IPlan } from "../../../shared/types.ts";
import { Markdown } from "./Markdown";

const ROWS = 10;
/** In the order they matter: what is stuck, what is moving, what is left, what is finished. */
const STATUS: Record<string, { label: string; tone: IStatusTone }> = {
  blocked: { label: "Blocked", tone: "warning" },
  in_progress: { label: "Building", tone: "info" },
  review: { label: "Reviewing", tone: "info" },
  todo: { label: "To do", tone: "neutral" },
  done: { label: "Done", tone: "success" },
};
const ORDER = Object.keys(STATUS);

/** Progress of the project's build agent, which keeps its own files in `.pm/`. */
export const BuildPlan = ({ plan }: { plan: IPlan }) => {
  const [limit, setLimit] = useState(ROWS);
  const tasks = plan.tasks.toSorted((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const done = tasks.filter((task) => task.status === "done").length;

  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between text-sm">
        <h2 className="font-medium">Build plan</h2>
        <span className="text-muted-foreground tabular-nums">
          {done} of {tasks.length} done
        </span>
      </div>
      {plan.blocked && (
        <div role="alert" className="mb-3 rounded-lg border border-warning p-3">
          <Markdown>{plan.blocked}</Markdown>
        </div>
      )}
      <ul className="divide-y rounded-lg border">
        {tasks.slice(0, limit).map((task) => {
          const { label, tone } = STATUS[task.status] ?? { label: task.status, tone: "neutral" };
          return (
            <li key={task.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate">{task.title}</p>
                {task.blockedReason && (
                  <p className="break-words text-muted-foreground">{task.blockedReason}</p>
                )}
              </div>
              <StatusBadge tone={tone}>{label}</StatusBadge>
            </li>
          );
        })}
      </ul>
      <LoadMore hasMore={tasks.length > limit} isPending={false} onLoadMore={() => setLimit(limit + ROWS)} />
    </section>
  );
};
