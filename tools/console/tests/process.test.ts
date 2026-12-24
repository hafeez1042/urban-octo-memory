import os from "node:os";
import { describe, expect, it } from "vitest";
import { run, stopAll } from "../server/process.ts";
import { isAlive, sleep, waitUntil } from "./helpers/startConsole.ts";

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
    const script = 'process.stdout.write("one\\ntw");setTimeout(() => process.stdout.write("o\\n\\nthree"), 100)';
    await node(script, { onLine: (line: string) => lines.push(line) });
    expect(lines).toEqual(["one", "two", "three"]);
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

  it.skipIf(IS_WINDOWS)("forces a program that ignores the request to stop", async () => {
    const controller = new AbortController();
    const script = 'process.on("SIGTERM", () => {});setInterval(() => {}, 1000);console.log("ready")';
    const onLine = () => controller.abort(new Error("Stopped"));
    await expect(node(script, { signal: controller.signal, onLine })).rejects.toThrow("Stopped");
  }, 10_000);

  it("stops a program that takes too long", async () => {
    await expect(node("setInterval(() => {}, 1000)", { minutes: 0.005 })).rejects.toThrow("did not finish within");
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
