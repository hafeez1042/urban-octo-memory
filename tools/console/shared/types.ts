export const STAGES = ["build", "review", "test", "fix"] as const;
export type IStage = (typeof STAGES)[number];

export type ITaskStatus = "queued" | "running" | "needs_you" | "done" | "stopped";

export interface IStageRun {
  stage: IStage;
  status: "running" | "passed" | "failed";
  startedAt: string;
  finishedAt?: string;
}

export interface ITask {
  id: string;
  title: string;
  prompt: string;
  status: ITaskStatus;
  runs: IStageRun[];
  /** Why the task stopped and what is needed. */
  reason?: string;
  /** What the person answered; used by the next fix. */
  guidance?: string;
  branch: string;
  worktree: string;
  /** The Claude session that builds and fixes this task. */
  sessionId: string;
  workItemId?: number;
  pullRequestUrl?: string;
  createdAt: string;
}

export interface ILogEntry {
  at: string;
  stage: IStage | "setup";
  kind: "text" | "tool" | "output";
  text: string;
}

/** One entry of `.pm/tasks.json`, written by the `build` agent. */
export interface IPlanTask {
  id: string;
  title: string;
  status: string;
  blockedReason?: string | null;
}

export interface IPlan {
  phase: string;
  tasks: IPlanTask[];
  blocked: string | null;
}

export interface IChatSummary {
  id: string;
  title: string;
  updatedAt: string;
  isRunning: boolean;
}

export interface IChatMessage {
  role: "user" | "assistant";
  text: string;
  tools: string[];
}

export interface IChat extends IChatSummary {
  messages: IChatMessage[];
  error?: string;
}

export interface ISettings {
  parallel: number;
  /** Shell commands of the test stage, run in order. */
  checks: string[];
  azure: { organizationUrl: string; project: string; repository: string; hasToken: boolean };
}

export interface IMcpServer {
  name: string;
  target: string;
}

export interface IWorkItem {
  id: number;
  title: string;
  type: string;
  state: string;
}
