import fs from "node:fs";
import path from "node:path";
import { UsageLimit, UserError } from "./errors.ts";
import { listMcpServers, MCP_FILE } from "./mcp.ts";
import { ROOT } from "./paths.ts";
import { IS_WINDOWS, run } from "./process.ts";
import { packageManagerOf } from "./project.ts";
import { getSettings } from "./settings.ts";
import { limitEndsAt } from "./usageLimit.ts";

const ERROR_LENGTH = 400;
const STEP_LENGTH = 160;
const WORK_COMMANDS = ["git status", "git diff", "git log", "git show", "git rm", "git mv", "mkdir"];
/** Anything else would need quotes, here and on the command line. */
const SIMPLE_COMMAND = /^[\w@:./ -]+$/;

/**
 * Nobody can answer a permission prompt here, so what the work needs is allowed up front, and no more. A
 * project allows other commands in its own `.claude/settings.json`.
 */
const workPermissions = () => {
  const { name = "npm" } = packageManagerOf(ROOT) ?? {};
  const checks = getSettings().checks.filter((command) => SIMPLE_COMMAND.test(command));
  const commands = [name, ...WORK_COMMANDS, ...checks].map((command) => `Bash(${command} *)`);
  // Claude Code writes names the same way.
  const servers = listMcpServers().map((server) => `mcp__${server.name.replaceAll(/[^\w-]/g, "_")}`);
  return ["--permission-mode", "acceptEdits", "--allowedTools", [...commands, ...servers].join(",")];
};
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
  return `${name}: ${String(detail)
    .replaceAll(cwd + path.sep, "")
    .slice(0, STEP_LENGTH)}`;
};

const toArguments = ({ session, readOnly }: IClaudeOptions) => {
  const args = ["-p", "--output-format", "stream-json", "--verbose"];
  if (session) args.push(session.isNew ? "--session-id" : "--resume", session.id);
  else args.push("--no-session-persistence");
  args.push(...(readOnly ? READ_PERMISSIONS : workPermissions()));
  // The project's own file: the folder of a task has it only after it was committed. A reviewer needs no servers.
  if (readOnly) args.push("--strict-mcp-config");
  else if (fs.existsSync(MCP_FILE)) args.push("--mcp-config", MCP_FILE);
  return args;
};

/** On Windows `claude` is a script, which needs a shell, and a shell splits what is not quoted. */
const start = (args: string[], options: Parameters<typeof run>[2]) =>
  IS_WINDOWS
    ? run(["claude", ...args.map((arg) => `"${arg}"`)].join(" "), [], { ...options, shell: true })
    : run("claude", args, options);

/** Runs one turn and returns the final answer. */
export const askClaude = async (options: IClaudeOptions): Promise<string> => {
  if (!fs.existsSync(options.cwd)) throw new UserError(`The folder ${options.cwd} was removed.`);
  // There is more than one when Claude went on after something it had left running finished.
  const results: IStreamEvent[] = [];
  const { code, errorOutput } = await start(toArguments(options), {
    cwd: options.cwd,
    env: options.env,
    input: options.prompt,
    signal: options.signal,
    minutes: options.minutes,
    onLine: (line) => {
      const event = parseEvent(line);
      if (event?.type === "assistant") event.message?.content?.forEach((block) => options.onBlock?.(block));
      if (event?.type === "result") results.push(event);
    },
  }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") throw new UserError("Claude Code is not installed or not on the PATH.");
    throw error;
  });
  const last = results.at(-1);
  if (code === 0 && last && !last.is_error) return results.map(({ result = "" }) => result).join("\n\n");

  const message = (last?.result || errorOutput).trim().slice(-ERROR_LENGTH);
  const until = limitEndsAt(message);
  if (until) throw new UsageLimit(message, until);
  throw new UserError(`Claude stopped: ${message || "no reason was given"}`);
};
