import fs from "node:fs";
import path from "node:path";
import { UsageLimit, UserError } from "./errors.ts";
import { listMcpServers, MCP_FILE } from "./mcp.ts";
import { ROOT } from "./paths.ts";
import { IS_WINDOWS, run } from "./process.ts";
import { packageManagerOf } from "./project.ts";
import { getSettings } from "./settings.ts";
import { dataFile } from "./store.ts";
import { limitEndsAt } from "./usageLimit.ts";

const ERROR_LENGTH = 400;
const STEP_LENGTH = 160;
const WORK_COMMANDS = ["git status", "git diff", "git log", "git show", "git rm", "git mv", "mkdir"];
/** Anything else would need quotes, here and on the command line. */
const SIMPLE_COMMAND = /^[\w@:./ -]+$/;
const toBashRule = (command: string) => `Bash(${command} *)`;

export type IClaudeRole = "chat" | "builder" | "reviewer";

/**
 * Nobody can answer a permission prompt here, so what the work needs is allowed up front, and no more. A
 * project allows other commands in its own `.claude/settings.json`.
 */
const workPermissions = () => {
  const { name = "npm" } = packageManagerOf(ROOT) ?? {};
  // Those of the project itself run through its package manager.
  const checks = getSettings().checks?.filter((command) => SIMPLE_COMMAND.test(command)) ?? [];
  const commands = [name, ...WORK_COMMANDS, ...checks].map(toBashRule);
  // Claude Code writes names the same way.
  const servers = listMcpServers().map((server) => `mcp__${server.name.replaceAll(/[^\w-]/g, "_")}`);
  return ["--permission-mode", "acceptEdits", "--allowedTools", [...commands, ...servers].join(",")];
};

/** An absolute path starts with two slashes there. A `?` stands for any character, so none ends the rule early. */
export const toReadRule = (file: string) => {
  const [, drive, rest = file] = /^([A-Za-z]):(.*)$/.exec(file) ?? [];
  const absolute = `${drive ? `/${drive.toLowerCase()}` : ""}${rest.replaceAll("\\", "/")}`;
  return `Read(/${absolute.replaceAll(/[^\w./-]/g, "?")})`;
};

/** The console does the rest of this itself, and the stash is shared with the person's own folder. */
const TASK_GIT = ["git commit", "git push", "git switch", "git stash"].map(toBashRule);

/** Refused in every permission mode, whatever the project itself allows. */
const DENIED: Record<IClaudeRole, string[]> = {
  chat: [],
  builder: TASK_GIT,
  reviewer: ["Edit", "Write", "NotebookEdit", ...TASK_GIT],
};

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
  /** What Claude is there for, and so what it may do. */
  role: IClaudeRole;
  /** Left out for a conversation nobody needs to see again. */
  session?: { id: string; isNew: boolean };
  env?: Record<string, string>;
  signal?: AbortSignal;
  /** `null`: only the person ends it. */
  minutes: number | null;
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

const toArguments = ({ session, role }: IClaudeOptions) => {
  const isReviewer = role === "reviewer";
  const args = ["-p", "--output-format", "stream-json", "--verbose"];
  if (session) args.push(session.isNew ? "--session-id" : "--resume", session.id);
  else args.push("--no-session-persistence");
  args.push(...(isReviewer ? ["--permission-mode", "default"] : workPermissions()));
  // The access token is in that file.
  args.push("--disallowedTools", [...DENIED[role], toReadRule(dataFile("settings.json"))].join(","));
  // The project's own file: the folder of a task has it only after it was committed. A reviewer needs no servers.
  if (isReviewer) args.push("--strict-mcp-config");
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
  const { code, stderr } = await start(toArguments(options), {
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

  // An answer from before it broke down is no reason.
  const message = ((last?.is_error && last.result) || stderr).trim().slice(-ERROR_LENGTH);
  const until = limitEndsAt(message);
  if (until) throw new UsageLimit(message, until);
  throw new UserError(`Claude stopped: ${message || "no reason was given"}`);
};
