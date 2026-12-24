import { cn } from "@repo/ui/lib/utils";
import type { ITask } from "../../../shared/types.ts";
import { pipelineOf, STAGE_LABEL } from "../lib/pipeline";
import { RunIcon } from "./RunIcon";

const isCurrent = (status: string) => status === "running" || status === "failed";

/** Build → Review → Test at a glance. Fix joins only when it was needed. */
export const Pipeline = ({ runs }: Pick<ITask, "runs">) => (
  <ol aria-label="Pipeline" className="flex items-center text-sm">
    {pipelineOf(runs).map(({ stage, status, count }, index) => (
      <li key={stage} className="flex items-center gap-1 sm:gap-1.5">
        {index > 0 && <span aria-hidden className="mr-0.5 ml-1.5 h-px w-2 bg-input sm:ml-2 sm:w-4" />}
        <RunIcon status={status} />
        <span className={cn(!isCurrent(status) && "text-muted-foreground")}>
          {STAGE_LABEL[stage]}
          {stage === "fix" && count > 1 && ` ×${count}`}
        </span>
      </li>
    ))}
  </ol>
);
