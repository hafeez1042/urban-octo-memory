#!/usr/bin/env node
// Stands in for the Claude CLI: same arguments, output format and transcript files, scripted answers.
import fs from "node:fs";
import path from "node:path";

const value = (flag) => process.argv[process.argv.indexOf(flag) + 1];
const isResume = process.argv.includes("--resume");
const id = isResume ? value("--resume") : value("--session-id");
const prompt = fs.readFileSync(0, "utf8");

const folder = path.join(process.env.CLAUDE_CONFIG_DIR, "projects", process.cwd().replaceAll(/[^a-zA-Z0-9]/g, "-"));
const transcript = path.join(folder, `${id}.jsonl`);
if (isResume !== fs.existsSync(transcript)) {
  console.error(isResume ? "No conversation found" : "Session ID already in use");
  process.exit(1);
}
fs.mkdirSync(folder, { recursive: true });
const record = (line) => fs.appendFileSync(transcript, `${JSON.stringify({ ...line, cwd: process.cwd() })}\n`);
const emit = (line) => console.log(JSON.stringify(line));

const answer = () => {
  if (prompt.startsWith("Review the uncommitted changes")) {
    const isBad = fs.existsSync("work.txt") && fs.readFileSync("work.txt", "utf8").includes("bad");
    return isBad ? "work.txt:1 is bad\nVERDICT: FAIL" : "VERDICT: PASS";
  }
  if (prompt.includes("ask me") && !prompt.includes("use blue")) return "NEEDS_YOU: Which colour?";
  if (prompt.startsWith("Fix this")) fs.writeFileSync("work.txt", "good\n");
  else if (prompt.includes("Follow CLAUDE.md")) fs.writeFileSync("work.txt", prompt.includes("start bad") ? "bad\n" : "good\n");
  return `Answer to: ${prompt.slice(0, 40)}`;
};

record({ type: "user", message: { role: "user", content: prompt } });
if (prompt.includes("be slow")) await new Promise((resolve) => setTimeout(resolve, 60_000));
await new Promise((resolve) => setTimeout(resolve, 150));
const text = answer();
const message = {
  role: "assistant",
  content: [
    { type: "tool_use", name: "Bash", input: { description: "Look around" } },
    { type: "text", text },
  ],
};
emit({ type: "assistant", message });
record({ type: "assistant", message });
emit({ type: "result", is_error: false, result: text });
