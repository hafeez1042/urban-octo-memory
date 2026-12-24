import { spawn, type ChildProcess } from "node:child_process";
import { UserError } from "./errors.ts";

export const IS_WINDOWS = process.platform === "win32";
const MAX_OUTPUT = 200_000;
/** How long a program gets to end by itself before it is forced to. */
const GRACE_MS = 3000;
const MINUTE_MS = 60_000;
const running = new Set<ChildProcess>();
let isClosing = false;

export interface IRunOptions {
  cwd: string;
  input?: string;
  env?: Record<string, string>;
  /** `command` is a whole command line. Only for commands from the settings file, never for request input. */
  shell?: boolean;
  signal?: AbortSignal;
  /** Something that hangs would otherwise keep its place forever. */
  minutes?: number;
  onLine?: (line: string) => void;
}

export interface IRunResult {
  code: number;
  output: string;
}

/** Signals the whole process tree: a shell or `pnpm` would otherwise leave its children running. */
const signalTree = (child: ChildProcess, signal: NodeJS.Signals) => {
  if (!child.pid) return;
  if (IS_WINDOWS) {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }).on("error", () => undefined);
    return;
  }
  try {
    process.kill(-child.pid, signal);
  } catch {
    // Everything in it has ended already.
  }
};

/** Also lets go of the output, which a program that escaped the tree could hold open forever. */
const force = (child: ChildProcess) => {
  signalTree(child, "SIGKILL");
  child.stdout?.destroy();
  child.stderr?.destroy();
};

const stop = (child: ChildProcess) => {
  signalTree(child, "SIGTERM");
  setTimeout(() => running.has(child) && force(child), GRACE_MS);
};

/**
 * Ends everything that was started, and waits for it. Whoever waits for a result gets none: the next
 * start then finds the work unfinished, instead of a failure that never was.
 */
export const stopAll = async () => {
  isClosing = true;
  const ended = [...running].map((child) => new Promise((resolve) => child.once("close", resolve)));
  running.forEach(stop);
  await Promise.all(ended);
};

export const run = (command: string, args: string[], options: IRunOptions): Promise<IRunResult> =>
  new Promise((resolve, reject) => {
    options.signal?.throwIfAborted();
    if (isClosing) return;
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      shell: options.shell ?? false,
      detached: !IS_WINDOWS,
      windowsHide: true,
    });
    running.add(child);
    const onAbort = () => stop(child);
    options.signal?.addEventListener("abort", onAbort, { once: true });
    let isLate = false;
    const onLate = () => {
      isLate = true;
      stop(child);
    };
    const limit = options.minutes ? setTimeout(onLate, options.minutes * MINUTE_MS) : undefined;

    let output = "";
    let partial = "";
    const collect = (chunk: string) => {
      output = (output + chunk).slice(-MAX_OUTPUT);
      const lines = (partial + chunk).split("\n");
      partial = lines.pop() ?? "";
      if (options.onLine) lines.filter((line) => line.trim()).forEach(options.onLine);
    };
    child.stdout.setEncoding("utf8").on("data", collect);
    child.stderr.setEncoding("utf8").on("data", collect);
    // The program may exit without reading its input.
    child.stdin.on("error", () => undefined).end(options.input ?? "");

    let leftovers: NodeJS.Timeout | undefined;
    const finish = () => {
      clearTimeout(limit);
      clearTimeout(leftovers);
      running.delete(child);
      options.signal?.removeEventListener("abort", onAbort);
    };
    child.on("error", (error) => {
      finish();
      reject(error);
    });
    // A server it left in the background keeps the output open, so "close" would never come.
    child.on("exit", () => (leftovers = setTimeout(() => force(child), GRACE_MS)));
    child.on("close", (code) => {
      finish();
      if (isClosing) return;
      if (partial.trim()) options.onLine?.(partial);
      if (options.signal?.aborted) reject(options.signal.reason as Error);
      else if (isLate) reject(new UserError(`“${command}” did not finish within ${options.minutes} minutes.`));
      else resolve({ code: code ?? 1, output });
    });
  });
