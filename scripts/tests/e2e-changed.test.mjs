import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { makeCopy, makeProgram } from "./helpers.mjs";

/** Notes down where and how `pnpm` was called. Fails when told to. */
const FAKE_PNPM = `import fs from "node:fs";
const call = { folder: process.cwd().split(/[\\\\/]/).slice(-2).join("/"), args: process.argv.slice(2) };
fs.appendFileSync(process.env.CALLS, JSON.stringify(call) + "\\n");
process.exit(Number(process.env.EXIT ?? 0));
`;

const setUp = (t) => {
  const project = makeCopy(t, "frontend/web/e2e", "tools/console/package.json");
  project.write("frontend/web/e2e/sample.spec.ts", "// Its own test\n");
  project.git("add", "-A");
  project.git("commit", "-qm", "sample");
  const calls = path.join(project.home, "calls.jsonl");
  const env = { ...makeProgram(project.home, "pnpm", FAKE_PNPM), CALLS: calls };
  /** What runs after these files were changed. */
  const afterChanging = (files, extra = {}) => {
    fs.rmSync(calls, { force: true });
    files.forEach((file) => project.write(file, "// changed\n"));
    const { status } = project.run("e2e-changed.mjs", [], { ...env, ...extra });
    project.git("add", "-A");
    project.git("commit", "-qm", "changed");
    const lines = fs.existsSync(calls) ? fs.readFileSync(calls, "utf8").trim().split("\n") : [];
    return { status, calls: lines.map((line) => JSON.parse(line)) };
  };
  const specs = fs
    .readdirSync(path.join(project.root, "frontend/web/e2e"))
    .filter((file) => file.endsWith(".spec.ts"));
  return {
    project,
    afterChanging,
    web: (...names) => ({ folder: "frontend/web", args: ["exec", "playwright", "test", ...names] }),
    specs,
  };
};
const CONSOLE = { folder: "tools/console", args: ["test:e2e"] };

test("runs only the browser tests that a change can break", (t) => {
  const { afterChanging, web, specs } = setUp(t);
  const all = web(...specs.map((spec) => `e2e/${spec}`));

  assert.deepEqual(
    afterChanging(["README.md", "tools/console/notes.md", "services/core/src/app.ts"]).calls,
    [],
  );
  assert.deepEqual(afterChanging(["frontend/web/src/features/sample/SamplePage.tsx"]).calls, [
    web("e2e/sample.spec.ts", "e2e/layout.spec.ts"),
  ]);
  assert.deepEqual(afterChanging(["frontend/web/e2e/auth.spec.ts"]).calls, [web("e2e/auth.spec.ts")]);
  assert.deepEqual(afterChanging(["frontend/web/src/lib/http.ts"]).calls, [all]);
  assert.deepEqual(afterChanging(["frontend/web/src/features/new-thing/NewThingPage.tsx"]).calls, [all]);
  assert.deepEqual(afterChanging(["tools/console/server/main.ts"]).calls, [CONSOLE]);
  assert.deepEqual(afterChanging(["packages/ui/src/patterns/Pager.tsx"]).calls, [all]);
  assert.deepEqual(afterChanging(["docker/nginx.conf"]).calls, [all]);
});

test("counts what is committed on a branch, but not what is on main", (t) => {
  const { project, afterChanging, web } = setUp(t);
  afterChanging(["frontend/web/src/lib/http.ts"]);
  project.git("switch", "-qc", "task");
  afterChanging(["frontend/web/e2e/auth.spec.ts"]);
  assert.deepEqual(afterChanging(["README.md"]).calls, [web("e2e/auth.spec.ts")]);
  project.git("branch", "-D", "main");
  assert.deepEqual(afterChanging(["notes.md"]).calls, []);
});

test("fails when the tests fail", (t) => {
  const { afterChanging } = setUp(t);
  const { status, calls } = afterChanging(["packages/ui/src/patterns/Pager.tsx"], { EXIT: "3" });
  assert.equal(status, 3);
  assert.equal(calls.length, 1);
});
