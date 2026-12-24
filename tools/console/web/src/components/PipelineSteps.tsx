import { cn } from "@repo/ui/lib/utils";
import { CheckIcon, CircleIcon, LoaderCircleIcon, XIcon } from "lucide-react";
import { STAGES, type IStage, type IStageRun, type ITask } from "../../../shared/types.ts";
import { STAGE_LABEL } from "./taskStatus";

const LOOK = {
  waiting: { Icon: CircleIcon, className: "text-muted-foreground", label: "not started" },
  running: { Icon: LoaderCircleIcon, className: "font-medium text-info [&>svg]:animate-spin", label: "running" },
  passed: { Icon: CheckIcon, className: "text-success", label: "passed" },
  failed: { Icon: XIcon, className: "text-destructive", label: "failed" },
} as const;

/** The latest run of a stage; a later fix makes earlier review and test results outdated. */
const stateOf = (runs: IStageRun[], stage: IStage) => {
  const index = runs.findLastIndex((run) => run.stage === stage);
  const lastFix = runs.findLastIndex((run) => run.stage === "fix");
  const isOutdated = (stage === "review" || stage === "test") && index < lastFix;
  return index === -1 || isOutdated ? "waiting" : (runs[index]?.status ?? "waiting");
};

/** Build → Review → Test → Fix. Fix appears only when it was needed. */
export const PipelineSteps = ({ runs }: Pick<ITask, "runs">) => {
  const fixes = runs.filter((run) => run.stage === "fix").length;
  const stages = STAGES.filter((stage) => stage !== "fix" || fixes > 0);
  return (
    <ol aria-label="Pipeline" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {stages.map((stage) => {
        const { Icon, className, label } = LOOK[stateOf(runs, stage)];
        return (
          <li key={stage} className={cn("flex items-center gap-1.5", className)}>
            <Icon aria-hidden className="size-4" />
            {STAGE_LABEL[stage]}
            {stage === "fix" && fixes > 1 && ` ×${fixes}`}
            <span className="sr-only">{label}</span>
          </li>
        );
      })}
    </ol>
  );
};
