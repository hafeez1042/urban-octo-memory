import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { check, resolveConfig } from "prettier";
import { makeCopy } from "./helpers.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const { ESLint } = createRequire(path.join(ROOT, "packages/eslint-config/package.json"))("eslint");

test("a new migration is found by its name, runs in one transaction, and passes lint", async (t) => {
  const project = makeCopy(t, "services/core/migrations/helpers");
  const { status, output } = project.run("create-migration.mjs", ["add-status-to-orders"]);
  assert.equal(status, 0, output);
  const [file] = /services\/core\/migrations\/\d{14}-add-status-to-orders\.cjs/.exec(output);

  const { up } = createRequire(import.meta.url)(path.join(project.root, file));
  const calls = [];
  const sequelize = { transaction: (work) => work("the transaction") };
  await up({ sequelize, addColumn: (...args) => calls.push(args) }, { STRING: () => "text" });
  assert.deepEqual(calls, [["orders", "status", { type: "text" }, { transaction: "the transaction" }]]);

  const text = project.read(file);
  const eslint = new ESLint({ cwd: path.join(ROOT, "services/core") });
  const [{ messages }] = await eslint.lintText(text, { filePath: path.join(ROOT, file) });
  assert.deepEqual(messages, []);
  assert.ok(await check(text, { ...(await resolveConfig(import.meta.filename)), filepath: file }));
});

test("a migration needs a name that says what it does", (t) => {
  const project = makeCopy(t, "services/core/migrations/helpers");
  for (const args of [[], ["status"], ["Add Status"], ["../../add-status"], ["add-status.js"]]) {
    const { status, output } = project.run("create-migration.mjs", args);
    assert.equal(status, 1, output);
    assert.match(output, /^Usage:/);
  }
  assert.equal(project.git("status", "--porcelain"), "");
});
