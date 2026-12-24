import type { IStatusTone } from "@repo/ui/patterns/StatusBadge";
import type { IStage, ITaskStatus } from "../../../shared/types.ts";

export const TASK_STATUS: Record<ITaskStatus, { label: string; tone: IStatusTone }> = {
  needs_you: { label: "Needs you", tone: "warning" },
  running: { label: "Running", tone: "info" },
  queued: { label: "Waiting", tone: "neutral" },
  stopped: { label: "Stopped", tone: "neutral" },
  done: { label: "Done", tone: "success" },
};

const PLAN_STATUS: Record<string, { label: string; tone: IStatusTone }> = {
  todo: { label: "To do", tone: "neutral" },
  in_progress: { label: "Building", tone: "info" },
  review: { label: "Reviewing", tone: "info" },
  blocked: { label: "Blocked", tone: "warning" },
  done: { label: "Done", tone: "success" },
};

export const planStatus = (status: string) => PLAN_STATUS[status] ?? { label: status, tone: "neutral" as const };

export const STAGE_LABEL: Record<IStage | "setup", string> = {
  setup: "Setup",
  build: "Build",
  review: "Review",
  test: "Test",
  fix: "Fix",
};
