import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const { platform } = process;
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "windows-"));
const calls = path.join(folder, "calls");

/** The code as it runs on Windows, with a `taskkill` that writes down what it is asked to end. */
const loadForWindows = async () => {
  const script = `#!/bin/sh\necho "$@" >> '${calls}'\nkill -9 "$2"\n`;
  fs.writeFileSync(path.join(folder, "taskkill"), script, { mode: 0o755 });
  vi.stubEnv("PATH", folder + path.delimiter + process.env.PATH);
  vi.resetModules();
  Object.defineProperty(process, "platform", { value: "win32" });
  return import("../server/process.ts").finally(() =>
    Object.defineProperty(process, "platform", { value: platform }),
  );
};
const readCalls = () => (fs.existsSync(calls) ? fs.readFileSync(calls, "utf8").trim().split("\n") : []);

afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(folder, { recursive: true, force: true });
});

/** Windows knows programs by a number, and soon gives that of one that has ended to another. */
describe.skipIf(platform === "win32")("ending a program on Windows", () => {
  it("ends one that runs, and never uses the number of one that has ended", async () => {
    const { run } = await loadForWindows();
    const node = (script: string, signal?: AbortSignal, onLine?: (line: string) => void) =>
      run(process.execPath, ["-e", script], { cwd: os.tmpdir(), minutes: null, signal, onLine });

    // It ends at once. What it started keeps the output open for longer than the console waits.
    const { code } = await node(`
      const options = { stdio: ["ignore", "inherit", "ignore"] };
      require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 5000)"], options).unref();`);
    expect(code).toBe(0);
    expect(readCalls()).toEqual([]);

    const controller = new AbortController();
    let pid = "";
    const running = node(
      "console.log(process.pid); setInterval(() => {}, 1000)",
      controller.signal,
      (line) => {
        pid = line;
        controller.abort(new Error("Stopped"));
      },
    );
    await expect(running).rejects.toThrow("Stopped");
    expect(readCalls()).toEqual([`/pid ${pid} /T /F`]);
  }, 15_000);
});
