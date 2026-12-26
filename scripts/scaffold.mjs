#!/usr/bin/env node
// Copies the reference entity (ExampleTask) under a new name, so generated code always matches the
// real patterns: API, web screens and tests. Usage: pnpm scaffold <EntityName> [--cursor]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { format, resolveConfig } from "prettier";

const ROOT = path.resolve(import.meta.dirname, "..");

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const readArguments = () => {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { cursor: { type: "boolean" } },
    });
    if (positionals.length === 1 && /^[a-z][\w\s-]*$/i.test(positionals[0]))
      return [positionals[0], values.cursor];
  } catch {
    // An unknown option.
  }
  return fail("Usage: pnpm scaffold <EntityName> [--cursor]");
};
const [input, isCursor] = readArguments();
const words = input
  .replaceAll(/([a-z0-9])([A-Z])/g, "$1 $2")
  .replaceAll(/([A-Z])([A-Z][a-z])/g, "$1 $2")
  .toLowerCase()
  .split(/[^a-z0-9]+/)
  .filter(Boolean);

const IRREGULAR = { person: "people", child: "children", quiz: "quizzes", shelf: "shelves" };
const UNCOUNTABLE = /^(data|equipment|feedback|information|media|metadata|money|news|series|software|staff)$/;
const pluralize = (word) => {
  if (UNCOUNTABLE.test(word)) fail(`"${word}" has no plural. Use a name such as "${word} item".`);
  if (/[^aiosu]s$/.test(word) && word !== "lens") fail(`"${word}" looks like a plural. Use the singular.`);
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  if (word.endsWith("sis")) return `${word.slice(0, -2)}es`;
  return /(s|x|z|ch|sh)$/.test(word) ? `${word}es` : `${word}s`;
};
const capitalize = (word) => word[0].toUpperCase() + word.slice(1);

const namesOf = (parts) => {
  const pascal = parts.map(capitalize).join("");
  return {
    pascal,
    camel: pascal[0].toLowerCase() + pascal.slice(1),
    snake: parts.join("_"),
    kebab: parts.join("-"),
    upper: parts.join("_").toUpperCase(),
    text: parts.join(" "),
    title: capitalize(parts.join(" ")),
  };
};
const one = namesOf(words);
const many = namesOf([...words.slice(0, -1), pluralize(words.at(-1))]);
const EXISTING = ["user", "audit_log", "session", "health", "example_task"];
if (EXISTING.includes(one.snake)) fail(`${one.pascal} already exists.`);
/** The generated code already uses these words for something else. */
const TAKEN = ["actor", "api", "error", "id", "key", "model", "object", "response", "row", "test"];
if (TAKEN.includes(one.snake))
  fail(`"${one.text}" has another meaning here. Use a name such as "${one.text} record".`);
try {
  // JavaScript itself knows best which words cannot name a variable: case, return, package.
  new Function(`"use strict"; const ${one.camel} = 0;`);
} catch {
  fail(`"${one.camel}" is a reserved word in JavaScript. Use a name such as "${one.text} record".`);
}

/** Stand-ins while renaming, so a new name that itself contains "Task" is not renamed again. */
const toStandIns = (count, names) =>
  Object.fromEntries(Object.keys(names).map((form) => [form, `\u0001${count}.${form}\u0001`]));
const ONE = toStandIns("one", one);
const MANY = toStandIns("many", many);
const fillIn = (text) =>
  text.replaceAll(/\u0001(\w+)\.(\w+)\u0001/g, (_, count, form) => ({ one, many })[count][form]);

/** Text a person reads: "New task" becomes "New order item", while the variable becomes `orderItem`. */
const replaceProse = (prose) =>
  prose
    .replaceAll(/\bTasks\b/g, MANY.title)
    .replaceAll(/\bTask\b/g, ONE.title)
    .replaceAll(/\btasks\b/g, MANY.text)
    .replaceAll(/\btask\b/g, ONE.text);
const isProse = (text) => /^[A-Z]|\s/.test(text);

const rename = (source) =>
  fillIn(
    source
      .replaceAll("ExampleTasks", MANY.pascal)
      .replaceAll("ExampleTask", ONE.pascal)
      .replaceAll("exampleTasks", MANY.camel)
      .replaceAll("exampleTask", ONE.camel)
      .replaceAll("example_tasks", MANY.snake)
      .replaceAll("example_task", ONE.snake)
      .replaceAll("example-tasks", MANY.kebab)
      .replaceAll("example-task", ONE.kebab)
      .replaceAll("example tasks", MANY.text)
      .replaceAll("EXAMPLE_TASK", ONE.upper)
      .replaceAll(/"[^"\n]*"|>[^<>{}=;]+</g, (text) =>
        isProse(text.slice(1, -1)) ? replaceProse(text) : text,
      )
      .replaceAll(/`Task \$/g, `\`${ONE.title} $`)
      .replaceAll(/Actions for Task\b/g, `Actions for ${ONE.title}`)
      .replaceAll("Tasks", MANY.pascal)
      .replaceAll("Task", ONE.pascal)
      .replaceAll(/\btasks/g, MANY.camel)
      .replaceAll(/\btask/g, ONE.camel),
  );

const read = (file) => readFileSync(path.join(ROOT, file), "utf8");
const git = (...args) =>
  execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

/** A project deletes ExampleTask once it has its own entities. From then on, git still has the reference. */
const readReference = (file) => {
  if (existsSync(path.join(ROOT, file))) return read(file);
  const deletedIn = git("log", "-1", "--format=%H", "--diff-filter=D", "--", file).trim();
  try {
    return git("show", `${deletedIn ? `${deletedIn}^` : "HEAD"}:${file}`);
  } catch {
    return fail(`This clone has too little history to find ${file}. Run "git fetch --unshallow" first.`);
  }
};

/** The reference may have changed since this script was written. Better to stop than to leave out a step. */
const replaceOnce = (source, from, to) => {
  const result = source.replace(from, to);
  if (result === source) fail(`scripts/scaffold.mjs no longer fits ExampleTask, looking for: ${from}`);
  return result;
};

/** Keyset pagination has no totals, sorting or pages, so the tests for those go. */
const toCursor = {
  "services/core/src/repositories/exampleTask.repository.ts": (source) =>
    replaceOnce(
      source,
      "  constructor()",
      '  protected override readonly pagination = "cursor";\n\n  constructor()',
    ),
  "services/core/tests/api/exampleTasks.test.ts": (source) =>
    replaceOnce(source, /\ndescribe\("offset pagination"[^]*$/, ""),
  "services/core/tests/security/exampleTasks.security.test.ts": (source) =>
    [/ *\{ orderBy: "created_by" \},\n/, / *expect\(response\.body\.meta\.total\)\.toBe\(0\);\n/].reduce(
      (result, line) => replaceOnce(result, line, ""),
      source,
    ),
  "frontend/web/src/queries/useGetExampleTasks.ts": (source) =>
    replaceOnce(
      replaceOnce(source, "{ useListQuery, useQuery }", "{ useCursorQuery, useQuery }"),
      /(useGetExampleTasks = \(query: IQueryOptions\) =>\s+)useListQuery\([^;]*\);/,
      `$1useCursorQuery({
        key: ["example-tasks", "list", query],
        load: (cursor) => exampleTaskService.getPage({ ...query, cursor }),
      });`,
    ),
};

const timestamp = new Date().toISOString().replaceAll(/\D/g, "").slice(0, 14);
const SHARED_FILES = [
  "packages/types/src/schema/exampleTask.ts",
  "packages/types/src/contracts/exampleTask.ts",
  "services/core/src/models/exampleTask.model.ts",
  "services/core/src/repositories/exampleTask.repository.ts",
  "services/core/src/services/exampleTask.service.ts",
  "services/core/src/controllers/exampleTask.controller.ts",
  "services/core/src/routes/exampleTask.routes.ts",
  "services/core/tests/api/exampleTasks.test.ts",
  "services/core/tests/security/exampleTasks.security.test.ts",
  "frontend/web/src/services/exampleTask.service.ts",
  "frontend/web/src/queries/useGetExampleTasks.ts",
  "frontend/web/src/mutations/useExampleTaskMutations.ts",
];
const SCREEN_FILES = [
  "frontend/web/src/features/example-tasks/ExampleTasksPage.tsx",
  "frontend/web/src/features/example-tasks/ExampleTaskFormPage.tsx",
  "frontend/web/src/features/example-tasks/components/ExampleTaskTable.tsx",
  "frontend/web/e2e/fixtures/exampleTask.ts",
  "frontend/web/e2e/example-tasks.spec.ts",
];

const outputs = [...SHARED_FILES, ...(isCursor ? [] : SCREEN_FILES)].map((file) => {
  const adjust = (isCursor && toCursor[file]) || ((source) => source);
  return [rename(file), rename(adjust(readReference(file)))];
});
outputs.push([
  `services/core/migrations/${timestamp}-create-${many.kebab}.cjs`,
  rename(readReference("services/core/migrations/20260829000200-create-example-tasks.cjs")),
]);

const permission = (suffix) => `PermissionEnum.${one.upper}_${suffix}`;
/** [file, marker, lines]: new lines go above the marker. */
const REGISTRATIONS = [
  ["packages/types/src/index.ts", "// scaffold:contracts", [`export * from "./contracts/${one.camel}";`]],
  ["packages/types/src/index.ts", "// scaffold:schemas", [`export * from "./schema/${one.camel}";`]],
  [
    "packages/types/src/schema/user.ts",
    "// scaffold:permissions",
    ["READ", "WRITE", "ALL"].map((kind) => `${one.upper}_${kind} = "${one.snake}.${kind.toLowerCase()}",`),
  ],
  [
    "packages/types/src/schema/user.ts",
    "// scaffold:member",
    [`${permission("READ")},`, `${permission("WRITE")},`],
  ],
  ["packages/types/src/schema/user.ts", "// scaffold:viewer", [`${permission("READ")},`]],
  [
    "services/core/src/routes/index.ts",
    "// scaffold:routes",
    [`routes.use("/${many.kebab}", ${one.camel}Routes);`],
  ],
  [
    "services/core/src/routes/index.ts",
    "\nexport const routes",
    [`import { ${one.camel}Routes } from "./${one.camel}.routes";`],
  ],
];
const SCREEN_REGISTRATIONS = [
  [
    "frontend/web/src/routes/AppRoutes.tsx",
    'import { useAuth } from "@/providers/AuthProvider";',
    [
      `import { ${one.pascal}FormPage } from "@/features/${many.kebab}/${one.pascal}FormPage";`,
      `import { ${many.pascal}Page } from "@/features/${many.kebab}/${many.pascal}Page";`,
    ],
  ],
  [
    "frontend/web/src/routes/AppRoutes.tsx",
    "// scaffold:navigation",
    [`{ to: "/${many.kebab}", label: "${many.title}", permission: ${permission("READ")} },`],
  ],
  [
    "frontend/web/src/routes/AppRoutes.tsx",
    "// scaffold:pages",
    [
      `{ path: "/${many.kebab}", element: <${many.pascal}Page />, permission: ${permission("READ")} },`,
      `{ path: "/${many.kebab}/new", element: <${one.pascal}FormPage />, permission: ${permission("WRITE")} },`,
      `{ path: "/${many.kebab}/:id/edit", element: <${one.pascal}FormPage />, permission: ${permission("WRITE")} },`,
    ],
  ],
  [
    "frontend/web/e2e/layout.spec.ts",
    "// scaffold:imports",
    [`import { make${one.pascal}, mock${many.pascal} } from "./fixtures/${one.camel}";`],
  ],
  [
    "frontend/web/e2e/layout.spec.ts",
    "// scaffold:pages",
    [
      `{ path: "/${many.kebab}", ready: "Search ${many.text}" },`,
      `{ path: "/${many.kebab}/new", ready: "Title" },`,
      `{ path: \`/${many.kebab}/\${makeId(1)}/edit\`, ready: "Title" },`,
    ],
  ],
  [
    "frontend/web/e2e/layout.spec.ts",
    "// scaffold:mocks",
    [`await mock${many.pascal}(page, [make${one.pascal}(1, { title: LONG_TEXT })]);`],
  ],
];

const insertAbove = (source, marker, lines) => {
  const index = source.indexOf(marker);
  if (index === -1) fail(`Marker missing: ${marker.trim()}`);
  const indent = /[ \t]*$/.exec(source.slice(0, index))[0];
  return source.slice(0, index) + lines.map((line) => `${line}\n${indent}`).join("") + source.slice(index);
};

// Everything is prepared before anything is written, so a problem leaves no half-made entity.
for (const [file] of outputs)
  if (existsSync(path.join(ROOT, file))) fail(`${file} already exists. Nothing was written.`);
const changed = new Map();
for (const [file, marker, lines] of [...REGISTRATIONS, ...(isCursor ? [] : SCREEN_REGISTRATIONS)]) {
  changed.set(file, insertAbove(changed.get(file) ?? read(file), marker, lines));
}
// A longer or shorter name moves the line breaks.
const config = await resolveConfig(import.meta.filename);
const formatted = [...outputs, ...changed].map(async ([file, source]) => [
  file,
  await format(source, { ...config, filepath: file }),
]);
for (const [file, source] of await Promise.all(formatted)) {
  mkdirSync(path.dirname(path.join(ROOT, file)), { recursive: true });
  writeFileSync(path.join(ROOT, file), source);
  console.log(`${changed.has(file) ? "updated" : "created"} ${file}`);
}

console.log(`
Next: change the starter fields (title, description, completed) in the type, contract, model, migration,
form, table and tests. Decide who may see which rows in getScope(). Then:
  pnpm --filter @services/core db:migrate && pnpm build && pnpm lint && pnpm check-types && pnpm test`);
if (isCursor) console.log("Build the screen with useCursorQuery and LoadMore; ActivityPage is the example.");
