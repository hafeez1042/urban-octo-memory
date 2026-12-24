import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import type { ILogEntry, ITask } from "../../shared/types.ts";

const DIST = path.resolve(import.meta.dirname, "../../dist");
const FAKE_CLAUDE = path.join(import.meta.dirname, "bin");
const POLL_MS = 100;
const ATTEMPTS = 200;
const CLOSING_MS = 8000;

export const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Windows keeps a folder while a program is still ending in it. `rmSync` would not wait for that. */
export const removeFolder = (folder: string) =>
  fs.promises.rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

/** A program that ended stays listed until its parent looks, which in some containers never happens. */
export const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  const state = `/proc/${pid}/stat`;
  return !(fs.existsSync(state) && fs.readFileSync(state, "utf8").includes(") Z "));
};

/** Tries until `read` returns something. */
export const waitUntil = async <T>(
  what: string,
  read: () => Promise<T | undefined | false> | T | undefined | false,
) => {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const value = await read();
    if (value) return value;
    await sleep(POLL_MS);
  }
  throw new Error(`Never happened: ${what}`);
};

/** One call of the fake Claude CLI. */
export interface IClaudeCall {
  args: string[];
  prompt: string;
  cwd: string;
  pid: number;
  port?: string;
}

/** What projects get: the built files and nothing around them. Returns the program. */
export const installProgram = (home: string) => {
  const folder = path.join(home, "program");
  fs.cpSync(DIST, folder, { recursive: true });
  return path.join(folder, "pm-console.js");
};

export const createRepository = (root: string) => {
  fs.mkdirSync(root, { recursive: true });
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  fs.writeFileSync(path.join(root, "README.md"), "A project\n");
  git("add", "-A");
  git("commit", "-qm", "start");
  return git;
};

/** A throwaway repository with the real server running on it, and a fake Claude. `seed` fills it first. */
export const startConsole = async (seed?: (folders: { root: string; claude: string }) => void) => {
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "console-")));
  const root = path.join(home, "app");
  const claude = path.join(home, "claude");
  const program = installProgram(home);
  const git = createRepository(root);
  seed?.({ root, claude });
  const port = await freePort();
  const url = `http://localhost:${port}`;

  const start = async () => {
    const child = spawn(process.execPath, [program], {
      cwd: root,
      env: {
        ...process.env,
        PATH: FAKE_CLAUDE + path.delimiter + process.env.PATH,
        CONSOLE_PORT: String(port),
        CLAUDE_CONFIG_DIR: claude,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stderr.pipe(process.stderr);
    await new Promise<void>((resolve, reject) => {
      child.stdout.once("data", () => resolve());
      child.once("exit", () => reject(new Error("The console did not start")));
    });
    return child;
  };
  let server = await start();

  const call = async <T = { message: string }>(method: string, route: string, body?: unknown) => {
    const response = await fetch(`${url}/api${route}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as T };
  };

  const readTask = async (id: string) =>
    (await call<{ task: ITask; log: ILogEntry[] }>("GET", `/tasks/${id}`)).body;

  /** Says how far it did get, which is all there is to go by when it happens on another computer. */
  const waitFor = async (id: string, status: ITask["status"]) => {
    const read = async () => {
      const { task } = await readTask(id);
      return task.status === status && task;
    };
    return waitUntil(`${id} is ${status}`, read).catch(async (error: Error) => {
      const { task, log } = await readTask(id);
      const runs = task.runs.map((run) => `${run.stage}:${run.status}`);
      const state = { status: task.status, blocker: task.blocker, runs, log: log.slice(-5) };
      throw new Error(`${error.message}, but ${JSON.stringify(state, null, 2)}`);
    });
  };

  const close = async (signal: NodeJS.Signals = "SIGTERM", again?: NodeJS.Signals) => {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill(signal);
    await sleep(100);
    if (again) server.kill(again);
    await exited;
  };

  const readCalls = () => {
    const file = path.join(claude, "calls.jsonl");
    const lines = fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n") : [];
    return lines.map((line) => JSON.parse(line) as IClaudeCall);
  };

  return {
    home,
    root,
    port,
    url,
    git,
    /** Makes the project run this before every commit or push, also those of tasks. */
    setHook: (name: string, script: string) =>
      fs.writeFileSync(path.join(root, ".git/hooks", name), `#!/bin/sh\n${script}\n`, { mode: 0o755 }),
    removeHook: (name: string) => fs.rmSync(path.join(root, ".git/hooks", name)),
    call,
    readTask,
    waitFor,
    /** Everything Claude was asked so far. */
    claudeCalls: readCalls,
    /** Makes Claude refuse all work with this message, until it is called without one. */
    setLimit: (message?: string) => {
      const file = path.join(claude, "limit");
      fs.mkdirSync(claude, { recursive: true });
      if (message) fs.writeFileSync(file, message);
      else fs.rmSync(file, { force: true });
    },
    /** From here on nobody reads what the console prints, and printing fails. */
    loseTerminal: () => {
      server.stdout.destroy();
      server.stderr.destroy();
    },
    close,
    open: async () => {
      server = await start();
    },
    restart: async (signal?: NodeJS.Signals, again?: NodeJS.Signals) => {
      await close(signal, again);
      server = await start();
    },
    stop: async () => {
      // One that hangs must not stay behind when the tests are over.
      const hanging = setTimeout(() => server.kill("SIGKILL"), CLOSING_MS);
      if (server.exitCode === null && server.signalCode === null) await close();
      clearTimeout(hanging);
      // On Windows the console is ended at once, without a chance to end what it started. Not ended by its
      // number either: that may be the number of another program by now.
      fs.mkdirSync(claude, { recursive: true });
      fs.writeFileSync(path.join(claude, "over"), "");
      await removeFolder(home);
    },
  };
};

export type IConsole = Awaited<ReturnType<typeof startConsole>>;
