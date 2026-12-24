import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { askClaude, describeStep } from "../server/claude.ts";

afterEach(() => vi.unstubAllEnvs());

describe("asking Claude", () => {
  it.skipIf(process.platform === "win32")("says so when Claude Code is not installed", async () => {
    vi.stubEnv("PATH", "");
    await expect(askClaude({ prompt: "Hello", cwd: os.tmpdir() })).rejects.toThrow(
      "Claude Code is not installed or not on the PATH.",
    );
  });

  it("does not blame Claude when the folder is gone", async () => {
    const cwd = path.join(os.tmpdir(), "no-such-folder");
    await expect(askClaude({ prompt: "Hello", cwd })).rejects.toThrow(`The folder ${cwd} was removed.`);
  });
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
