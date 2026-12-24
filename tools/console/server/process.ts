import { spawn, type ChildProcess } from "node:child_process";

const IS_WINDOWS = process.platform === "win32";
const MAX_OUTPUT = 200_000;
const running = new Set<ChildProcess>();

export interface IRunOptions {
  cwd: string;
  input?: string;
  env?: Record<string, string>;
  /** Run through a shell. Only for commands from the settings file, never for request input. */
  shell?: boolean;
  signal?: AbortSignal;
  onLine?: (line: string) => void;
}

export interface IRunResult {
  code: number;
  output: string;
}

/** Ends the whole process tree: a shell or `pnpm` would otherwise leave its children running. */
const stop = (child: ChildProcess) => {
  if (!child.pid) return;
  if (IS_WINDOWS) {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
    return;
  }
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
};

export const stopAll = () => running.forEach(stop);

export const run = (command: string, args: string[], options: IRunOptions): Promise<IRunResult> =>
  new Promise((resolve, reject) => {
    options.signal?.throwIfAborted();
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

    const finish = () => {
      running.delete(child);
      options.signal?.removeEventListener("abort", onAbort);
    };
    child.on("error", (error) => {
      finish();
      reject(error);
    });
    child.on("close", (code) => {
      finish();
      if (partial.trim()) options.onLine?.(partial);
      if (options.signal?.aborted) reject(options.signal.reason as Error);
      else resolve({ code: code ?? 1, output });
    });
  });
