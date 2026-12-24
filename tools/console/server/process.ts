import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { UserError } from "./errors.ts";

export const IS_WINDOWS = process.platform === "win32";
const MAX_OUTPUT = 200_000;
/** Asked ever more firmly to end. Only the first makes test tools close the servers they started. */
const SIGNALS: NodeJS.Signals[] = ["SIGINT", "SIGTERM", "SIGKILL"];
/** How long a program gets each time. */
const GRACE_MS = 3000;
const MINUTE_MS = 60_000;
/** Every program that runs, with the numbers of what it is known to have started. */
const running = new Map<ChildProcess, Set<number>>();
let isClosing = false;

export interface IRunOptions {
  cwd: string;
  input?: string;
  env?: Record<string, string>;
  /** `command` is a whole command line. Only for commands from the settings file, never for request input. */
  shell?: boolean;
  signal?: AbortSignal;
  /** Something that hangs would otherwise keep its place forever. `null`: only the person ends it. */
  minutes: number | null;
  onLine?: (line: string) => void;
}

export interface IRunResult {
  code: number;
  /** Everything it printed. */
  output: string;
  /** Without what it printed as an error or a warning. */
  stdout: string;
  /** Only that. */
  stderr: string;
}

/** Completes the family, and returns who left the group: Playwright starts a web server that way. */
const findOutsiders = (group: number, family: Set<number>) => {
  const { stdout } = spawnSync("ps", ["-A", "-o", "pid=", "-o", "ppid=", "-o", "pgid="], {
    encoding: "utf8",
  });
  const processes = (stdout ?? "").split("\n").map((line) => {
    const [pid = 0, parent = 0, itsGroup = 0] = line.trim().split(/\s+/).map(Number);
    return { pid, parent, itsGroup };
  });
  // Going through a set also visits what is added on the way: children of children.
  for (const member of family.add(group)) {
    for (const { pid, parent } of processes) if (parent === member) family.add(pid);
  }
  return processes.filter(({ pid, itsGroup }) => itsGroup !== group && family.has(pid));
};

const send = (pid: number, signal: NodeJS.Signals) => {
  try {
    process.kill(pid, signal);
  } catch {
    // It has ended already.
  }
};

/** Signals the whole process tree: a shell or `pnpm` would otherwise leave its children running. */
const signalTree = (child: ChildProcess, signal: NodeJS.Signals) => {
  if (!child.pid) return;
  if (IS_WINDOWS) {
    // Windows soon gives the number of a program that has ended to another one.
    if (child.exitCode !== null || child.signalCode !== null) return;
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }).on(
      "error",
      () => undefined,
    );
    return;
  }
  const outsiders = findOutsiders(child.pid, running.get(child) ?? new Set());
  send(-child.pid, signal);
  // Asked politely, a program ends the servers it started by itself. Forced, it leaves them behind.
  if (signal !== "SIGINT") outsiders.forEach(({ pid }) => send(pid, signal));
};

/** Also lets go of the output, which a program that escaped the tree could hold open forever. */
const force = (child: ChildProcess) => {
  signalTree(child, "SIGKILL");
  child.stdout?.destroy();
  child.stderr?.destroy();
};

/** What it left in the background, such as a web server, would keep its port for good. */
const endLeftovers = (child: ChildProcess) => {
  // Windows cannot find them any more, once what started them is gone.
  if (IS_WINDOWS || !child.pid) return;
  send(-child.pid, "SIGKILL");
  running.get(child)?.forEach((pid) => send(pid, "SIGKILL"));
};

const stop = (child: ChildProcess, [signal = "SIGKILL", ...firmer] = SIGNALS) => {
  if (!running.has(child)) return;
  if (signal === "SIGKILL") {
    force(child);
    return;
  }
  signalTree(child, signal);
  setTimeout(stop, GRACE_MS, child, firmer);
};

/**
 * Ends everything that was started, and waits for it. Whoever waits for a result gets none: the next
 * start then finds the work unfinished, instead of a failure that never was.
 */
export const stopAll = async () => {
  isClosing = true;
  const children = [...running.keys()];
  const ended = children.map((child) => new Promise((resolve) => child.once("close", resolve)));
  children.forEach((child) => stop(child));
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
    running.set(child, new Set());
    const onAbort = () => stop(child);
    options.signal?.addEventListener("abort", onAbort, { once: true });
    let isLate = false;
    const onLate = () => {
      isLate = true;
      stop(child);
    };
    const limit = options.minutes ? setTimeout(onLate, options.minutes * MINUTE_MS) : undefined;

    let output = "";
    let stdout = "";
    let stderr = "";
    let partial = "";
    const readLines = (chunk: string) => {
      partial += chunk;
      // One line can have megabytes, such as one with a picture.
      if (!chunk.includes("\n")) return;
      const lines = partial.split("\n");
      partial = lines.pop() ?? "";
      lines.filter((line) => line.trim()).forEach((line) => options.onLine?.(line));
    };
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      output = (output + chunk).slice(-MAX_OUTPUT);
      stdout = (stdout + chunk).slice(-MAX_OUTPUT);
      if (options.onLine) readLines(chunk);
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      output = (output + chunk).slice(-MAX_OUTPUT);
      stderr = (stderr + chunk).slice(-MAX_OUTPUT);
    });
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
      endLeftovers(child);
      finish();
      if (isClosing) return;
      if (partial.trim()) options.onLine?.(partial);
      if (options.signal?.aborted) reject(options.signal.reason as Error);
      else if (isLate)
        reject(new UserError(`“${command}” did not finish within ${options.minutes} minutes.`));
      else resolve({ code: code ?? 1, output, stdout, stderr });
    });
  });
