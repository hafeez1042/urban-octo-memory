import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { run, stopAll, type IRunOptions } from "../server/process.ts";
import { freePort, isAlive, sleep, waitUntil } from "./helpers/startConsole.ts";

const IS_WINDOWS = process.platform === "win32";
const PLACE = { cwd: os.tmpdir(), minutes: null };
const node = (script: string, options: Partial<IRunOptions> = {}) =>
  run(process.execPath, ["-e", script], { ...PLACE, ...options });

/** Starts another program that shares its output, prints its number, and then does `next`. */
const withChild = (next: string) => `
  const child = require("child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "inherit" });
  console.log(child.pid);
  ${next}`;

describe("running a program", () => {
  it("returns its exit code and everything it printed", async () => {
    const result = await node('process.stdout.write("out");process.stderr.write("err");process.exitCode = 3');
    expect(result.code).toBe(3);
    expect(result.output).toContain("out");
    expect(result.output).toContain("err");
    expect(result.stdout).toBe("out");
    expect(result.stderr).toBe("err");
  });

  it("passes on the input and the environment", async () => {
    const script = 'process.stdin.on("data", (data) => console.log(data + process.env.COLOUR))';
    expect((await node(script, { input: "sky ", env: { COLOUR: "blue" } })).output).toBe("sky blue\n");
  });

  it("hands over whole lines, also when they arrive in pieces", async () => {
    const lines: string[] = [];
    const script =
      'process.stdout.write("one\\ntw");setTimeout(() => process.stdout.write("o\\n\\nthree"), 100)';
    await node(script, { onLine: (line: string) => lines.push(line) });
    expect(lines).toEqual(["one", "two", "three"]);
  });

  it("keeps what is printed as an error apart, so it never ends up inside a line", async () => {
    const lines: string[] = [];
    const script = `
      process.stdout.write("on");
      setTimeout(() => process.stderr.write("warning\\n"), 100);
      setTimeout(() => process.stdout.write("e\\n"), 200);`;
    const { output, stderr } = await node(script, { onLine: (line: string) => lines.push(line) });
    expect(lines).toEqual(["one"]);
    expect(stderr).toBe("warning\n");
    expect(output).toBe("onwarning\ne\n");
  });

  it("fails when the program does not exist", async () => {
    await expect(run("no-such-program", [], PLACE)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("does not wait for something left running in the background, and ends it", async () => {
    const { code, output } = await node(withChild("child.unref();"));
    expect(code).toBe(0);
    if (!IS_WINDOWS) await waitUntil("it ended", () => !isAlive(Number(output)));
  }, 10_000);

  /** As many test commands do: a server in the background with its output in a file, then the tests. */
  it.skipIf(IS_WINDOWS).each([
    ["when the tests are over", "exit 1", false],
    ["when they are stopped", "sleep 1000", true],
  ])(
    "ends a server that writes nowhere, %s",
    async (_, tests, isStopped) => {
      const controller = new AbortController();
      let pid = 0;
      const command = `sleep 1000 > /dev/null 2>&1 & echo $!; sleep 1; ${tests}`;
      const onLine = (line: string) => {
        pid = Number(line);
        if (isStopped) controller.abort(new Error("Stopped"));
      };
      const running = run(command, [], { ...PLACE, shell: true, signal: controller.signal, onLine });
      if (isStopped) await expect(running).rejects.toThrow("Stopped");
      else expect((await running).code).toBe(1);
      await waitUntil("the server has ended", () => !isAlive(pid));
    },
    10_000,
  );

  it("ends everything the program started when it is stopped", async () => {
    const controller = new AbortController();
    let pid = 0;
    const running = node(withChild("setInterval(() => {}, 1000)"), {
      signal: controller.signal,
      onLine: (line: string) => {
        pid = Number(line);
        controller.abort(new Error("Stopped"));
      },
    });
    await expect(running).rejects.toThrow("Stopped");
    await waitUntil("it ended", () => !isAlive(pid));
    await expect(node("0", { signal: controller.signal })).rejects.toThrow("Stopped");
  }, 10_000);

  it.skipIf(IS_WINDOWS)(
    "asks a program to stop, then insists, then forces it",
    async () => {
      const controller = new AbortController();
      const heard: string[] = [];
      const script = `
      for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => console.log(signal));
      setInterval(() => {}, 1000);
      console.log("ready");`;
      const onLine = (line: string) => {
        heard.push(line);
        if (line === "ready") controller.abort(new Error("Stopped"));
      };
      await expect(node(script, { signal: controller.signal, onLine })).rejects.toThrow("Stopped");
      expect(heard).toEqual(["ready", "SIGINT", "SIGTERM"]);
    },
    15_000,
  );

  it.skipIf(IS_WINDOWS).each([
    ["when the program does not react", "process.on('SIGINT', () => {}); start();"],
    [
      "when what started the program ended at once",
      `require("child_process").spawn(process.execPath, ["-e", process.env.INNER], { stdio: "inherit" }); setInterval(() => {}, 1000);`,
    ],
  ])(
    "also ends a server in a group of its own, %s",
    async (_, script) => {
      const start = `const start = () => {
        const options = { detached: true, stdio: "ignore" };
        const server = require("child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], options);
        console.log(server.pid);
        setInterval(() => {}, 1000);
      };`;
      const controller = new AbortController();
      let pid = 0;
      const onLine = (line: string) => {
        pid = Number(line);
        controller.abort(new Error("Stopped"));
      };
      const env = { INNER: `${start} process.on("SIGINT", () => {}); start();` };
      await expect(node(start + script, { signal: controller.signal, onLine, env })).rejects.toThrow(
        "Stopped",
      );
      expect(pid).toBeGreaterThan(0);
      await waitUntil("the server has ended", () => !isAlive(pid));
    },
    15_000,
  );

  it("also ends the web server that Playwright started for its tests", async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "playwright-"));
    const file = (name: string, text: string) => fs.writeFileSync(path.join(folder, name), text);
    const port = await freePort();
    file(
      "server.cjs",
      `require("http").createServer((_, answer) => answer.end("ok")).listen(${port}, "127.0.0.1")`,
    );
    file(
      "playwright.config.cjs",
      `module.exports = { reporter: "line", webServer: { command: "node server.cjs", url: "http://127.0.0.1:${port}" } }`,
    );
    const library = JSON.stringify(createRequire(import.meta.url).resolve("@playwright/test"));
    file("wait.spec.cjs", `const { test } = require(${library}); test("waits", () => new Promise(() => {}))`);
    const isServing = () =>
      fetch(`http://127.0.0.1:${port}`).then(
        () => true,
        () => false,
      );

    const controller = new AbortController();
    const cli = path.join(path.dirname(createRequire(import.meta.url).resolve("@playwright/test")), "cli.js");
    const running = run(process.execPath, [cli, "test"], {
      ...PLACE,
      cwd: folder,
      signal: controller.signal,
    });
    const stopped = expect(running).rejects.toThrow("Stopped");
    await waitUntil("the server answers", isServing);
    controller.abort(new Error("Stopped"));
    await stopped;
    await waitUntil("the server has ended", async () => !(await isServing()));
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }, 30_000);

  it("stops a program that takes too long", async () => {
    await expect(node("setInterval(() => {}, 1000)", { minutes: 0.005 })).rejects.toThrow(
      "did not finish within",
    );
  }, 10_000);

  it("ends everything on closing, reports no result, and starts nothing more", async () => {
    const file = path.join(os.tmpdir(), `started-${process.pid}`);
    let isReported = false;
    let pid = 0;
    const script = "console.log(process.pid);setInterval(() => {}, 1000)";
    const report = () => (isReported = true);
    node(script, { onLine: (line: string) => (pid = Number(line)) }).then(report, report);
    while (pid === 0) await sleep(20);
    await stopAll();
    expect(isAlive(pid)).toBe(false);
    node('require("fs").writeFileSync(process.env.FILE, "")', { env: { FILE: file } }).then(report, report);
    await sleep(500);
    expect(isReported).toBe(false);
    expect(fs.existsSync(file)).toBe(false);
  }, 10_000);
});
