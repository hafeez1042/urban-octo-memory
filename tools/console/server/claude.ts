import fs from "node:fs";
import path from "node:path";
import { UsageLimit, UserError } from "./errors.ts";
import { IS_WINDOWS, run } from "./process.ts";
import { limitEndsAt } from "./usageLimit.ts";

const ERROR_LENGTH = 400;
const STEP_LENGTH = 160;
/** Nobody can answer a permission prompt here, so what the work needs is allowed up front, and no more. */
const WORK_COMMANDS = ["pnpm", "git status", "git diff", "git log", "git show", "git rm", "git mv", "mkdir"];
const WORK_PERMISSIONS = [
  "--permission-mode",
  "acceptEdits",
  "--allowedTools",
  WORK_COMMANDS.map((command) => `Bash(${command} *)`).join(","),
];
const READ_PERMISSIONS = ["--permission-mode", "default", "--disallowedTools", "Edit,Write,NotebookEdit"];

export interface IContentBlock {
  type: string;
  text?: string;
  name?: string;
  input?: Record<string, unknown>;
}

interface IStreamEvent {
  type: string;
  message?: { content?: IContentBlock[] };
  is_error?: boolean;
  result?: string;
}

export interface IClaudeOptions {
  prompt: string;
  cwd: string;
  /** Left out for a conversation nobody needs to see again. */
  session?: { id: string; isNew: boolean };
  /** Refuses edits; used by the reviewer. */
  readOnly?: boolean;
  env?: Record<string, string>;
  signal?: AbortSignal;
  minutes?: number;
  onBlock?: (block: IContentBlock) => void;
}

const parseEvent = (line: string): IStreamEvent | null => {
  try {
    return JSON.parse(line) as IStreamEvent;
  } catch {
    return null;
  }
};

/** `Bash: Run the tests`: a tool call in one short line, with paths as seen from the project. */
export const describeStep = ({ name = "Tool", input = {} }: IContentBlock, cwd: string) => {
  const detail = input.description ?? input.file_path ?? input.command ?? input.pattern;
  if (!detail) return name;
  return `${name}: ${String(detail).replaceAll(cwd + path.sep, "").slice(0, STEP_LENGTH)}`;
};

const toArguments = ({ session, readOnly, cwd }: IClaudeOptions) => {
  const args = ["-p", "--output-format", "stream-json", "--verbose"];
  if (session) args.push(session.isNew ? "--session-id" : "--resume", session.id);
  else args.push("--no-session-persistence");
  args.push(...(readOnly ? READ_PERMISSIONS : WORK_PERMISSIONS));
  if (fs.existsSync(path.join(cwd, ".mcp.json"))) args.push("--mcp-config", ".mcp.json");
  return args;
};

/** On Windows `claude` is a script, which needs a shell, and a shell splits what is not quoted. */
const start = (args: string[], options: Parameters<typeof run>[2]) =>
  IS_WINDOWS
    ? run(["claude", ...args.map((arg) => `"${arg}"`)].join(" "), [], { ...options, shell: true })
    : run("claude", args, options);

/** Runs one turn and returns the final answer. */
export const askClaude = async (options: IClaudeOptions): Promise<string> => {
  let result: IStreamEvent | undefined;
  const { code, output } = await start(toArguments(options), {
    cwd: options.cwd,
    env: options.env,
    input: options.prompt,
    signal: options.signal,
    minutes: options.minutes,
    onLine: (line) => {
      const event = parseEvent(line);
      if (event?.type === "assistant") event.message?.content?.forEach((block) => options.onBlock?.(block));
      if (event?.type === "result") result = event;
    },
  }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") throw new UserError("Claude Code is not installed or not on the PATH.");
    throw error;
  });
  if (code === 0 && result && !result.is_error) return result.result ?? "";

  const message = (result?.result ?? output).trim().slice(-ERROR_LENGTH);
  const until = limitEndsAt(message);
  if (until) throw new UsageLimit(message, until);
  throw new UserError(`Claude stopped: ${message || "no reason was given"}`);
};
