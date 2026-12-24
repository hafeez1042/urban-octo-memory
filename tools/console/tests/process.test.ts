import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { run, stopAll } from "../server/process.ts";
import { freePort, isAlive, sleep, waitUntil } from "./helpers/startConsole.ts";

const IS_WINDOWS = process.platform === "win32";
const cwd = os.tmpdir();
const node = (script: string, options = {}) => run(process.execPath, ["-e", script], { cwd, ...options });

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
    const { output, errorOutput } = await node(script, { onLine: (line: string) => lines.push(line) });
    expect(lines).toEqual(["one"]);
    expect(errorOutput).toBe("warning\n");
    expect(output).toBe("onwarning\ne\n");
  });

  it("fails when the program does not exist", async () => {
    await expect(run("no-such-program", [], { cwd })).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("does not wait for something left running in the background, and ends it", async () => {
    const { code, output } = await node(withChild("child.unref();"));
    expect(code).toBe(0);
    if (!IS_WINDOWS) await waitUntil("it ended", () => !isAlive(Number(output)));
  }, 10_000);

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
    const running = run(process.execPath, [cli, "test"], { cwd: folder, signal: controller.signal });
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

  it("ends everything on closing, without reporting a result", async () => {
    let isReported = false;
    let pid = 0;
    const script = "console.log(process.pid);setInterval(() => {}, 1000)";
    const report = () => (isReported = true);
    node(script, { onLine: (line: string) => (pid = Number(line)) }).then(report, report);
    while (pid === 0) await sleep(20);
    await stopAll();
    expect(isAlive(pid)).toBe(false);
    node("0").then(report, report);
    await sleep(300);
    expect(isReported).toBe(false);
  }, 10_000);
});
