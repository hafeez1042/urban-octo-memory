import { cn } from "@ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import { useId, useState } from "react";
import type { ILogEntry, IStageRun, ITask } from "../../../shared/types.ts";
import { formatDuration } from "../lib/format";
import { STAGE_LABEL } from "../lib/pipeline";
import { RunIcon } from "./RunIcon";
import { RunLog } from "./RunLog";

const NONE = -1;

interface IRunItemProps {
  run: IStageRun;
  entries: ILogEntry[];
  isOpen: boolean;
  onToggle: () => void;
}

const RunItem = ({ run, entries, isOpen, onToggle }: IRunItemProps) => {
  const id = useId();
  return (
    <li>
      <h2>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={isOpen ? id : undefined}
          onClick={onToggle}
          className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm hover:bg-muted/50"
        >
          <RunIcon status={run.status} />
          <span className="font-medium">{STAGE_LABEL[run.stage]}</span>
          <span className="ml-auto text-muted-foreground tabular-nums">
            {run.finishedAt && formatDuration(run)}
          </span>
          <ChevronDownIcon
            aria-hidden
            className={cn("size-4 text-muted-foreground", isOpen && "rotate-180")}
          />
        </button>
      </h2>
      {isOpen && (
        <div id={id} className="px-4 pt-1 pb-4 sm:pl-11">
          <RunLog entries={entries} isRunning={run.status === "running"} />
        </div>
      )}
    </li>
  );
};

/** When finished, what Claude changed says more than a list of passed checks. */
const mostUseful = ({ status, runs }: ITask) =>
  status === "done"
    ? runs.findLastIndex((run) => run.stage === "build" || run.stage === "fix")
    : runs.length - 1;

export interface IRunListProps {
  task: ITask;
  log: ILogEntry[];
}

/** Every stage this task went through, in order. One is open: the latest, until the person picks another. */
export const RunList = ({ task, log }: IRunListProps) => {
  const [picked, setPicked] = useState<number>();
  const open = picked ?? mostUseful(task);
  return (
    <ol aria-label="Pipeline" className="divide-y rounded-lg border">
      {task.runs.map((run, index) => (
        <RunItem
          key={index}
          run={run}
          entries={log.filter((entry) => entry.run === index)}
          isOpen={index === open}
          onToggle={() => setPicked(index === open ? NONE : index)}
        />
      ))}
    </ol>
  );
};
