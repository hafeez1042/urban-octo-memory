import { cn } from "@repo/ui/lib/utils";
import { CheckIcon, CircleIcon, CirclePauseIcon, LoaderCircleIcon, XIcon } from "lucide-react";
import type { IStep } from "../lib/pipeline";

const LOOK = {
  waiting: { Icon: CircleIcon, className: "text-muted-foreground", label: "not started" },
  running: { Icon: LoaderCircleIcon, className: "animate-spin text-info", label: "running" },
  passed: { Icon: CheckIcon, className: "text-success", label: "passed" },
  failed: { Icon: XIcon, className: "text-destructive", label: "failed" },
  stopped: { Icon: CirclePauseIcon, className: "text-muted-foreground", label: "stopped" },
} as const;

export const RunIcon = ({ status }: Pick<IStep, "status">) => {
  const { Icon, className, label } = LOOK[status];
  return (
    <>
      <Icon aria-hidden className={cn("size-4 shrink-0", className)} />
      <span className="sr-only">{label}</span>
    </>
  );
};
