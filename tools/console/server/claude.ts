import fs from "node:fs";
import path from "node:path";
import { UserError } from "./errors.ts";
import { run } from "./process.ts";

const CLAUDE = process.env.CONSOLE_CLAUDE_BIN ?? "claude";
const ERROR_LENGTH = 400;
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
  sessionId: string;
  resume: boolean;
  /** Refuses edits; used by the reviewer. */
  readOnly?: boolean;
  env?: Record<string, string>;
  signal?: AbortSignal;
  onBlock?: (block: IContentBlock) => void;
}

const parseEvent = (line: string): IStreamEvent | null => {
  try {
    return JSON.parse(line) as IStreamEvent;
  } catch {
    return null;
  }
};

/** `Bash: Run the tests` — a tool call in one short line. */
export const describeTool = ({ name = "Tool", input = {} }: IContentBlock) => {
  const detail = input.description ?? input.file_path ?? input.command ?? input.pattern;
  return detail ? `${name}: ${String(detail).slice(0, 160)}` : name;
};

/** Runs one turn and returns the final answer. */
export const askClaude = async (options: IClaudeOptions): Promise<string> => {
  const args = ["-p", "--output-format", "stream-json", "--verbose"];
  args.push(options.resume ? "--resume" : "--session-id", options.sessionId);
  args.push(...(options.readOnly ? READ_PERMISSIONS : WORK_PERMISSIONS));
  if (fs.existsSync(path.join(options.cwd, ".mcp.json"))) args.push("--mcp-config", ".mcp.json");

  let result: IStreamEvent | undefined;
  const { code, output } = await run(CLAUDE, args, {
    cwd: options.cwd,
    env: options.env,
    input: options.prompt,
    shell: process.platform === "win32",
    signal: options.signal,
    onLine: (line) => {
      const event = parseEvent(line);
      if (event?.type === "assistant") event.message?.content?.forEach((block) => options.onBlock?.(block));
      if (event?.type === "result") result = event;
    },
  }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") throw new UserError("Claude Code is not installed or not on the PATH.");
    throw error;
  });
  if (code !== 0 || !result || result.is_error) {
    throw new UserError(`Claude stopped: ${(result?.result ?? output).trim().slice(-ERROR_LENGTH)}`);
  }
  return result.result ?? "";
};
