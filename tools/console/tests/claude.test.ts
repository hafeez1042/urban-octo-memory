import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { askClaude, describeStep, toReadRule, type IClaudeOptions } from "../server/claude.ts";

const QUESTION: IClaudeOptions = { prompt: "Hello", cwd: os.tmpdir(), role: "chat", minutes: 1 };

afterEach(() => vi.unstubAllEnvs());

describe("asking Claude", () => {
  it.skipIf(process.platform === "win32")("says so when Claude Code is not installed", async () => {
    vi.stubEnv("PATH", "");
    await expect(askClaude(QUESTION)).rejects.toThrow("Claude Code is not installed or not on the PATH.");
  });

  it("does not blame Claude when the folder is gone", async () => {
    const cwd = path.join(os.tmpdir(), "no-such-folder");
    await expect(askClaude({ ...QUESTION, cwd })).rejects.toThrow(`The folder ${cwd} was removed.`);
  });

  it.each([
    ["/home/ada/app/.pm/x.json", "Read(//home/ada/app/.pm/x.json)"],
    ["C:\\Users\\Ada (work)\\app, new\\.pm\\x.json", "Read(//c/Users/Ada??work?/app??new/.pm/x.json)"],
  ])("names the file %s the way its rules do", (file, rule) => expect(toReadRule(file)).toBe(rule));
});

describe("what Claude did", () => {
  it("is one short line", () => {
    const cwd = path.resolve("project");
    const step = (name: string, input: object) =>
      describeStep({ type: "tool_use", name, input: { ...input } }, cwd);
    expect(step("Edit", { file_path: path.join(cwd, "src", "a.ts") })).toBe(
      `Edit: ${path.join("src", "a.ts")}`,
    );
    expect(step("Bash", { command: "pnpm test", description: "Run the tests" })).toBe("Bash: Run the tests");
    expect(step("Bash", { command: "x".repeat(500) })).toHaveLength("Bash: ".length + 160);
    expect(step("TodoWrite", { todos: [] })).toBe("TodoWrite");
  });
});
