import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import type { ITask } from "../../shared/types.ts";

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A throwaway repository with the real server running on it. */
export const startConsole = async () => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "console-")));
  const root = path.join(home, "app");
  fs.mkdirSync(root);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  fs.writeFileSync(path.join(root, ".gitignore"), ".pm/\n");
  git("add", "-A");
  git("commit", "-qm", "start");

  const port = await freePort();
  const url = `http://localhost:${port}`;
  const start = async () => {
    const child = spawn(process.execPath, [path.resolve("server/main.ts")], {
      env: {
        ...process.env,
        CONSOLE_ROOT: root,
        CONSOLE_PORT: String(port),
        CONSOLE_CLAUDE_BIN: path.resolve("tests/helpers/fakeClaude.mjs"),
        CLAUDE_CONFIG_DIR: path.join(home, "claude"),
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    await new Promise<void>((resolve, reject) => {
      child.stdout.once("data", () => resolve());
      child.once("exit", () => reject(new Error("The console did not start")));
    });
    return child;
  };
  let server = await start();

  const call = async (method: string, route: string, body?: unknown) => {
    const response = await fetch(`${url}/api${route}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as never };
  };

  const waitFor = async (id: string, status: ITask["status"]) => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const { task } = (await call("GET", `/tasks/${id}`)).body as { task: ITask };
      if (task.status === status) return task;
      await sleep(100);
    }
    const { body } = await call("GET", `/tasks/${id}`);
    throw new Error(`Task never became ${status}: ${JSON.stringify(body)}`);
  };

  const close = async (signal: NodeJS.Signals = "SIGTERM") => {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill(signal);
    await exited;
  };

  return {
    root,
    port,
    url,
    git,
    call,
    waitFor,
    restart: async () => {
      await close("SIGKILL");
      server = await start();
    },
    stop: async () => {
      await close();
      fs.rmSync(home, { recursive: true, force: true });
    },
  };
};

export type IConsole = Awaited<ReturnType<typeof startConsole>>;
