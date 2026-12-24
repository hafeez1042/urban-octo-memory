import { StatusBadge } from "@repo/ui/patterns/StatusBadge";
import type { IPlan } from "../../../shared/types.ts";
import { planStatus } from "./taskStatus";

/** Progress of `pnpm autobuild`, which keeps its own files in `.pm/`. */
export const BuildPlan = ({ plan }: { plan: IPlan }) => {
  const done = plan.tasks.filter((task) => task.status === "done").length;
  return (
    <section aria-labelledby="plan-title" className="mt-10">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="plan-title" className="font-semibold">
          Build plan
        </h2>
        <span className="text-sm text-muted-foreground">
          {done} of {plan.tasks.length} done
        </span>
      </div>
      {plan.blocked && (
        <p role="alert" className="mb-3 rounded-lg border border-warning p-3 text-sm whitespace-pre-wrap">
          {plan.blocked}
        </p>
      )}
      <ul className="divide-y rounded-lg border">
        {plan.tasks.map((task) => {
          const { label, tone } = planStatus(task.status);
          return (
            <li key={task.id} className="flex items-center justify-between gap-4 p-3 text-sm">
              <div className="min-w-0">
                <p className="truncate">{task.title}</p>
                {task.blockedReason && <p className="text-muted-foreground">{task.blockedReason}</p>}
              </div>
              <StatusBadge tone={tone}>{label}</StatusBadge>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
