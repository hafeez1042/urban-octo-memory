// Stands in for the Claude CLI: same arguments, output format and transcript files, scripted answers.
import fs from "node:fs";
import path from "node:path";

const HOME = process.env.CLAUDE_CONFIG_DIR;
const args = process.argv.slice(2);
const valueOf = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const isResume = args.includes("--resume");
const id = valueOf(isResume ? "--resume" : "--session-id");
const prompt = fs.readFileSync(0, "utf8");

const emit = (line) => console.log(JSON.stringify(line));
const fail = (message) => {
  emit({ type: "result", is_error: true, result: message });
  process.exit(1);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

fs.mkdirSync(HOME, { recursive: true });
const call = { args, prompt, cwd: process.cwd(), pid: process.pid, port: process.env.E2E_PORT };
fs.appendFileSync(path.join(HOME, "calls.jsonl"), `${JSON.stringify(call)}\n`);

const folder = path.join(HOME, "projects", process.cwd().replaceAll(/[^a-zA-Z0-9]/g, "-"));
const transcript = path.join(folder, `${id}.jsonl`);
if (id && isResume !== fs.existsSync(transcript)) {
  fail(isResume ? "No conversation found" : "Session ID already in use");
}
const record = (line) => {
  if (!id) return;
  fs.mkdirSync(folder, { recursive: true });
  fs.appendFileSync(transcript, `${JSON.stringify({ ...line, cwd: process.cwd() })}\n`);
};

const LIMIT = path.join(HOME, "limit");
if (fs.existsSync(LIMIT)) fail(fs.readFileSync(LIMIT, "utf8"));

const isReview = prompt.startsWith("Review the uncommitted changes");
const review = () => {
  if (prompt.includes("forget the verdict")) return "Looks fine to me.";
  const isBad = fs.existsSync("work.txt") && fs.readFileSync("work.txt", "utf8").includes("bad");
  return isBad ? "- `work.txt:1` is bad\n\n**VERDICT: FAIL**" : "Nothing to fix.\n\nVERDICT: PASS";
};

const work = () => {
  const isStillBad = prompt.includes("start bad") && !prompt.includes("Fix this");
  const [, word = ""] = /use the word (\w+)/.exec(prompt) ?? [];
  fs.writeFileSync("work.txt", isStillBad ? "bad\n" : `good${word}\n`);
  return "I wrote `work.txt`.";
};

const answer = () => {
  if (isReview) return review();
  if (prompt.includes("ask me") && !prompt.includes("use blue"))
    return "I am not sure.\n\nNEEDS_YOU: Which colour?";
  if (prompt.includes("Follow CLAUDE.md")) return work();
  return `Answer to **${prompt.slice(0, 40)}**`;
};

/** Until its minute is over, or the tests are: on Windows nobody else ends it when its console is gone. */
const beSlow = async () => {
  for (let waited = 0; waited < 60_000; waited += 200) {
    if (fs.existsSync(path.join(HOME, "over")) || !fs.existsSync(HOME)) process.exit();
    await sleep(200);
  }
};

record({ type: "user", message: { role: "user", content: prompt } });
if (prompt.includes("be slow") && !isReview) await beSlow();
if (prompt.includes("break down") && !isReview) fail("Something broke");
await sleep(prompt.includes("take a moment") ? 1500 : 150);
const text = answer();
const step = { type: "tool_use", name: "Bash", input: { description: "Look around" } };
const message = { role: "assistant", content: [step, { type: "text", text }] };
emit({ type: "assistant", message });
record({ type: "assistant", message });
emit({ type: "result", is_error: false, result: text });
// The computer ran out of memory, after a first answer.
if (prompt.includes("be cut off")) process.kill(process.pid, "SIGKILL");
// Something it had left running finished, so it went on.
if (prompt.includes("in two parts"))
  emit({ type: "result", is_error: false, result: "The other command finished too." });
