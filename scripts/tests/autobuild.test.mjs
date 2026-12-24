import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mock, test } from "node:test";
import { detectLimit } from "../autobuild/profiles.mjs";
import { makeCopy, makeProgram } from "./helpers.mjs";

/** Plays the next step of `steps.json`: what the session leaves in .pm/, says, and exits with. */
const FAKE_CLAUDE = `import fs from "node:fs";
const prompt = fs.readFileSync(0, "utf8");
const steps = JSON.parse(fs.readFileSync(process.env.STEPS, "utf8"));
const step = steps.shift();
fs.writeFileSync(process.env.STEPS, JSON.stringify(steps));
const call = { prompt, args: process.argv.slice(2), profile: process.env.CLAUDE_CONFIG_DIR };
fs.appendFileSync(process.env.CALLS, JSON.stringify(call) + "\\n");
for (const [file, content] of Object.entries(step.files ?? {})) fs.writeFileSync(".pm/" + file, content);
if (step.stderr) console.error(step.stderr);
console.log(JSON.stringify({ type: "result", subtype: "success", is_error: Boolean(step.exit), result: step.says ?? "" }));
process.exitCode = step.exit ?? 0;
`;
const INPUTS = ["--plan", "docs/plan.md", "--schema", "docs/schema.md", "--ui", "docs/ui.html"];
const DONE = { files: { "state.json": '{"phase":"done"}' }, says: "AUTOBUILD_COMPLETE" };

const setUp = (t, steps) => {
  const project = makeCopy(t);
  for (const file of ["docs/plan.md", "docs/schema.md", "docs/ui.html"]) project.write(file, "text\n");
  const profiles = ["first", "second"].map((name) => path.join(project.home, name));
  profiles.forEach((folder) => fs.mkdirSync(folder));
  project.write("autobuild.profiles.json", JSON.stringify({ profiles }));

  const calls = path.join(project.home, "calls.jsonl");
  const env = {
    ...makeProgram(project.home, "claude", FAKE_CLAUDE),
    CALLS: calls,
    STEPS: path.join(project.home, "steps.json"),
  };
  fs.writeFileSync(env.STEPS, JSON.stringify(steps));
  return {
    project,
    profiles,
    build: (...args) => project.run("autobuild.mjs", args, env),
    calls: () =>
      fs.existsSync(calls)
        ? fs
            .readFileSync(calls, "utf8")
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line))
        : [],
  };
};

test("starts one session after another until the build is done", (t) => {
  const { project, build, calls } = setUp(t, [
    { files: { "tasks.json": '["done"]', "state.json": '{"phase":"building"}' }, says: "AUTOBUILD_CONTINUE" },
    DONE,
  ]);
  const { status, output } = build(...INPUTS);
  assert.equal(status, 0, output);
  assert.match(output, /build complete/);

  const [first, second, ...rest] = calls();
  assert.deepEqual(rest, []);
  assert.match(first.prompt, /^HEADLESS autobuild run #1\. .*--plan "docs\/plan\.md"/);
  assert.match(second.prompt, /run #2\./);
  assert.deepEqual(first.args.slice(0, 3), ["-p", "--agent", "build"]);
  assert.ok(!project.exists(".pm/autobuild.lock"));

  // The inputs are remembered, and a finished build is not started again.
  assert.equal(build().status, 0);
  assert.equal(calls().length, 2);
});

test("goes on with the next account when one reaches its usage limit", (t) => {
  const { profiles, build, calls } = setUp(t, [
    { stderr: "You've hit your limit · resets 3:40pm (UTC)", exit: 1 },
    DONE,
  ]);
  const { status, output } = build(...INPUTS);
  assert.equal(status, 0, output);
  assert.deepEqual(
    calls().map((call) => call.profile),
    profiles,
  );
});

test("stops when a person is needed, or when nothing moves", (t) => {
  const blocked = setUp(t, [
    { files: { "BLOCKED.md": "The mail password is missing" }, says: "AUTOBUILD_BLOCKED" },
  ]);
  const { status, output } = blocked.build(...INPUTS);
  assert.equal(status, 2);
  assert.match(output, /The mail password is missing/);

  const stalled = setUp(t, [{}, {}, {}, DONE]);
  const result = stalled.build(...INPUTS);
  assert.equal(result.status, 1);
  assert.match(result.output, /3 sessions ended without progress/);
  assert.equal(stalled.calls().length, 3);
});

test("does not start without its inputs, or while another one runs", (t) => {
  const { project, build, calls } = setUp(t, [DONE]);
  assert.match(build().output, /Missing inputs: plan, schema, ui/);
  assert.match(build(...INPUTS.with(1, "docs/other.md")).output, /plan file not found: docs\/other\.md/);

  project.write(".pm/autobuild.lock", JSON.stringify({ pid: process.pid }));
  const { status, output } = build(...INPUTS);
  assert.equal(status, 1);
  assert.match(output, /Another autobuild is running/);
  assert.deepEqual(calls(), []);
});

test("knows every way in which Claude says that a limit is reached", (t) => {
  const at = (hours, minutes = 0) => new Date(2026, 5, 10, hours, minutes);
  mock.timers.enable({ apis: ["Date"], now: at(12) });
  t.after(() => mock.timers.reset());
  const cases = {
    "You've hit your limit · resets 3:40pm (UTC)": ["account", at(15, 40)],
    "5-hour limit reached ∙ resets 15:30": ["account", at(15, 30)],
    "You've hit your session limit · resets 9am (UTC)": ["account", at(24 + 9)],
    "Claude AI usage limit reached|1781100000": ["account", new Date(1_781_100_000_000)],
    // Days away, so it only looks again from time to time.
    "You've hit your weekly limit · resets Jun 14, 3pm (UTC)": ["account", at(12, 30)],
    "You've hit your Opus limit · resets Jun 14, 3pm (UTC)": ["account", at(12, 30)],
    "You're out of extra usage · add funds to continue": ["account", at(12, 30)],
    "API Error: 529 overloaded_error": ["overloaded", at(12, 3)],
  };
  for (const [message, [kind, resetAt]] of Object.entries(cases)) {
    assert.deepEqual(detectLimit(message), { kind, resetAt }, message);
  }
  assert.equal(detectLimit("TypeError: something broke"), null);
});
