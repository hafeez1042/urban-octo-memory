export const STAGES = ["build", "review", "test", "fix"] as const;
export type IStage = (typeof STAGES)[number];

export type ITaskStatus = "queued" | "running" | "needs_you" | "done" | "stopped";

/** `stopped` is neither passed nor failed: the person stopped it, or it is waiting for an answer. */
export type IRunStatus = "running" | "passed" | "failed" | "stopped";

export interface IStageRun {
  stage: IStage;
  status: IRunStatus;
  startedAt: string;
  finishedAt?: string;
}

/** Why a task waits. A question needs an answer; anything else can simply be tried again. */
export interface IBlocker {
  message: string;
  isQuestion: boolean;
}

export interface ITask {
  id: string;
  title: string;
  prompt: string;
  status: ITaskStatus;
  runs: IStageRun[];
  blocker?: IBlocker;
  /** Queued, but Claude's usage limit ends only then. */
  waitUntil?: string;
  /** Everything the person added after the start, oldest first. */
  followUps: string[];
  /** The part of it that Claude has not dealt with yet. */
  todo?: string;
  /** What the last review or test found; empty once both pass. */
  findings?: string;
  branch: string;
  /** The branch that was checked out when the task was made, which is where it starts from. */
  base?: string;
  worktree: string;
  /** Whether the packages in its folder are installed. */
  isInstalled?: boolean;
  /** The Claude conversation that builds and fixes this task, once it has started. */
  sessionId?: string;
  workItemId?: number;
  pullRequestUrl?: string;
  /** Work that was finished after the pull request was opened, and is not in it yet. */
  hasUnsentWork?: boolean;
  createdAt: string;
}

export interface ILogEntry {
  at: string;
  /** Position in `ITask.runs`. */
  run: number;
  /** Who or what is speaking: the person, Claude, a step that was taken, a test command, or its output. */
  kind: "you" | "text" | "step" | "command" | "output";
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
  /** What Claude did before saying this. */
  steps: string[];
}

export interface IChat extends IChatSummary {
  messages: IChatMessage[];
  hasEarlier: boolean;
  error?: string;
}

export interface ISettings {
  /** Name of the project's folder. */
  project: string;
  /** Where it is, which tells the consoles of several projects apart. */
  folder: string;
  /** The branch checked out in it; empty when there is none. */
  branch: string;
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
