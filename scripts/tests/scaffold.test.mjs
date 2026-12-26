import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { test as base } from "node:test";
import { makeCopy } from "./helpers.mjs";

const EXAMPLE = path.resolve(import.meta.dirname, "../../services/core/src/models/exampleTask.model.ts");
/** Compares with ExampleTask, so there is nothing to test once a project has deleted it. */
const test = (name, check) => base(name, { skip: !existsSync(EXAMPLE) && "ExampleTask was deleted" }, check);

/** Only what the scaffolder reads, so these tests also pass in a project that has its own `Order` or `Task`. */
const makeProject = (t) =>
  makeCopy(
    t,
    "*xampleTask*",
    "*example-task*",
    "packages/types/src/index.ts",
    "packages/types/src/schema/user.ts",
    "services/core/src/routes/index.ts",
    "frontend/web/src/routes/AppRoutes.tsx",
    "frontend/web/e2e/layout.spec.ts",
    ".prettierrc.json",
  );

/** The files it says it made, without the ones it only added lines to. */
const scaffold = (project, ...args) => {
  const { status, output } = project.run("scaffold.mjs", args);
  assert.equal(status, 0, output);
  return [...output.matchAll(/^created (.+)$/gm)].map(([, file]) => file);
};

test("adds the API, the screens and the tests, and registers them", (t) => {
  const project = makeProject(t);
  const files = scaffold(project, "OrderItem");

  for (const file of [
    "packages/types/src/contracts/orderItem.ts",
    "services/core/src/repositories/orderItem.repository.ts",
    "services/core/tests/security/orderItems.security.test.ts",
    "frontend/web/src/features/order-items/OrderItemFormPage.tsx",
    "frontend/web/e2e/order-items.spec.ts",
  ]) {
    assert.ok(files.includes(file), file);
  }
  assert.ok(files.some((file) => /^services\/core\/migrations\/\d{14}-create-order-items\.cjs$/.test(file)));
  for (const file of files) assert.doesNotMatch(project.read(file), /task|example(?!\.com)/i, file);

  assert.match(project.read("packages/types/src/schema/user.ts"), /ORDER_ITEM_WRITE = "order_item\.write"/);
  assert.match(
    project.read("services/core/src/routes/index.ts"),
    /routes\.use\("\/order-items", orderItemRoutes\)/,
  );
  const app = project.read("frontend/web/src/routes/AppRoutes.tsx");
  assert.match(app, /to: "\/order-items", label: "Order items"/);
  assert.match(app, /path: "\/order-items\/:id\/edit"/);
  const layout = project.read("frontend/web/e2e/layout.spec.ts");
  assert.match(layout, /await mockOrderItems\(page, \[makeOrderItem\(1, \{ title: LONG_TEXT \}\)\]\);/);
  assert.match(layout, /path: `\/order-items\/\$\{makeId\(1\)\}\/edit`/);
});

test("--cursor adds an API that reads very large tables, without screens and without page numbers", (t) => {
  const project = makeProject(t);
  const files = scaffold(project, "StockMovement", "--cursor");

  assert.match(
    project.read("services/core/src/repositories/stockMovement.repository.ts"),
    /pagination = "cursor"/,
  );
  const queries = project.read("frontend/web/src/queries/useGetStockMovements.ts");
  assert.match(queries, /useCursorQuery\(\{/);
  assert.doesNotMatch(queries, /useListQuery/);
  assert.doesNotMatch(project.read("services/core/tests/api/stockMovements.test.ts"), /offset|total/);
  assert.deepEqual(
    files.filter((file) => /features|e2e/.test(file)),
    [],
  );
});

test("an entity called Task does not clash with ExampleTask", (t) => {
  const project = makeProject(t);
  scaffold(project, "Task");
  const layout = project.read("frontend/web/e2e/layout.spec.ts");
  assert.match(layout, /import \{ makeTask, mockTasks \} from "\.\/fixtures\/task";/);
  assert.match(layout, /import \{ makeExampleTask, mockExampleTasks \} from "\.\/fixtures\/exampleTask";/);
});

test("a name with “Task” in it is not renamed twice", (t) => {
  const project = makeProject(t);
  const files = scaffold(project, "SubTask");
  assert.ok(files.includes("frontend/web/src/features/sub-tasks/SubTasksPage.tsx"));
  const page = project.read("frontend/web/src/features/sub-tasks/SubTasksPage.tsx");
  assert.match(page, /"Sub tasks"/);
  assert.doesNotMatch(page, /sub.?sub/i);
});

test("still works after the project deleted ExampleTask", (t) => {
  const project = makeProject(t);
  const reference = project
    .git("ls-files")
    .split("\n")
    .filter((file) => /example-?task/i.test(file));
  project.git("rm", "-q", "--", ...reference);
  assert.ok(!project.exists("services/core/src/models/exampleTask.model.ts"));
  scaffold(project, "Order");

  project.git("commit", "-qm", "delete the reference");
  project.write("README.md", "Later work\n");
  project.git("add", "README.md");
  project.git("commit", "-qm", "later");
  scaffold(project, "Invoice");
  assert.match(project.read("services/core/src/models/invoice.model.ts"), /class Invoice extends Model/);

  // A shallow clone, as in a pipeline or a cloud session.
  project.write(".git/shallow", `${project.git("rev-parse", "HEAD")}\n`);
  const { status, output } = project.run("scaffold.mjs", ["Refund"]);
  assert.equal(status, 1);
  assert.match(output, /^This clone has too little history .+ Run "git fetch --unshallow" first\.$/m);
});

test("refuses what would not work, and then writes nothing", (t) => {
  const project = makeProject(t);
  const refuses = (args, message) => {
    const { status, output } = project.run("scaffold.mjs", args);
    assert.equal(status, 1, output);
    assert.match(output, message);
    assert.equal(project.git("status", "--porcelain"), "");
  };
  for (const args of [[], [""], ["2FACode"], ["Örder"], ["Order", "Item"], ["Order", "--curser"]])
    refuses(args, /^Usage:/);
  refuses(["Case"], /"case" is a reserved word/);
  refuses(["News"], /"news" has no plural/);
  refuses(["Orders"], /"orders" looks like a plural/);
  for (const name of ["Response", "Key", "Actor"]) refuses([name], /has another meaning here/);
  refuses(["User"], /User already exists/);

  project.write("services/core/src/models/order.model.ts", "// Somebody's work\n");
  project.git("add", "-A");
  project.git("commit", "-qm", "order");
  refuses(["Order"], /order\.model\.ts already exists\. Nothing was written\./);
});
