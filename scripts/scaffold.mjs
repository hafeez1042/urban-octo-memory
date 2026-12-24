#!/usr/bin/env node
// Copies the reference entity (ExampleTask) under a new name, so generated code always matches the
// real patterns: API, web screens and tests. Usage: pnpm scaffold <EntityName> [--cursor]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const isCursor = args.includes("--cursor");
const [input = ""] = args.filter((arg) => !arg.startsWith("--"));

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const words = input
  .replaceAll(/([a-z0-9])([A-Z])/g, "$1 $2")
  .toLowerCase()
  .split(/[^a-z0-9]+/)
  .filter(Boolean);
if (words.length === 0 || !/^[a-z]/.test(words[0])) fail("Usage: pnpm scaffold <EntityName> [--cursor]");

const IRREGULAR = { person: "people", child: "children" };
const pluralize = (word) => {
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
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
const RESERVED = ["user", "audit_log", "session", "health", "example_task"];
if (RESERVED.includes(one.snake)) fail(`${one.pascal} already exists.`);

/** Text a person reads: "New task" becomes "New order item", while the variable becomes `orderItem`. */
const replaceProse = (prose) =>
  prose
    .replaceAll(/\bTasks\b/g, many.title)
    .replaceAll(/\bTask\b/g, one.title)
    .replaceAll(/\btasks\b/g, many.text)
    .replaceAll(/\btask\b/g, one.text);
const isProse = (text) => /^[A-Z]|\s/.test(text);

const rename = (source) =>
  source
    .replaceAll("ExampleTasks", many.pascal)
    .replaceAll("ExampleTask", one.pascal)
    .replaceAll("exampleTasks", many.camel)
    .replaceAll("exampleTask", one.camel)
    .replaceAll("example_tasks", many.snake)
    .replaceAll("example_task", one.snake)
    .replaceAll("example-tasks", many.kebab)
    .replaceAll("example-task", one.kebab)
    .replaceAll("example tasks", many.text)
    .replaceAll("EXAMPLE_TASK", one.upper)
    .replaceAll(/"[^"\n]*"|>[^<>{}=;]+</g, (text) => (isProse(text.slice(1, -1)) ? replaceProse(text) : text))
    .replaceAll(/`Task \$/g, `\`${one.title} $`)
    .replaceAll(/Actions for Task\b/g, `Actions for ${one.title}`)
    .replaceAll("Tasks", many.pascal)
    .replaceAll("Task", one.pascal)
    .replaceAll(/\btasks/g, many.camel)
    .replaceAll(/\btask/g, one.camel);

const read = (file) => readFileSync(path.join(ROOT, file), "utf8");

/** Keyset pagination has no totals, sorting or pages, so the tests for those go. */
const toCursor = {
  "services/core/src/repositories/exampleTask.repository.ts": (source) =>
    source.replace("  constructor()", '  protected override readonly pagination = "cursor";\n\n  constructor()'),
  "services/core/tests/api/exampleTasks.test.ts": (source) =>
    `${source.slice(0, source.indexOf('describe("offset pagination"')).trimEnd()}\n`,
  "services/core/tests/security/exampleTasks.security.test.ts": (source) =>
    source
      .replace('    { orderBy: "created_by" },\n', "")
      .replace("    expect(response.body.meta.total).toBe(0);\n", ""),
  "frontend/web/src/queries/useGetExampleTasks.ts": (source) =>
    source
      .replace("{ useQuery }", "{ useCursorQuery, useQuery }")
      .replace(/(useGetExampleTasks = \(query: IQueryOptions\) =>\n) {2}useQuery\(.*\);/, (_, start) =>
        [
          `${start}  useCursorQuery({`,
          '    key: ["example-tasks", "list", query],',
          "    load: (cursor) => exampleTaskService.getPage({ ...query, cursor }),",
          "  });",
        ].join("\n"),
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
  return [rename(file), rename(adjust(read(file)))];
});
outputs.push([
  `services/core/migrations/${timestamp}-create-${many.kebab}.cjs`,
  rename(read("services/core/migrations/20260829000200-create-example-tasks.cjs")),
]);

const permission = (suffix) => `PermissionEnum.${one.upper}_${suffix}`;
const canWrite = `can(${permission("WRITE")})`;
/** [file, marker, lines]: new lines go above the marker. */
const REGISTRATIONS = [
  ["packages/types/src/index.ts", "// scaffold:contracts", [`export * from "./contracts/${one.camel}";`]],
  ["packages/types/src/index.ts", "// scaffold:schemas", [`export * from "./schema/${one.camel}";`]],
  [
    "packages/types/src/schema/user.ts",
    "// scaffold:permissions",
    ["READ", "WRITE", "ALL"].map((kind) => `${one.upper}_${kind} = "${one.snake}.${kind.toLowerCase()}",`),
  ],
  ["packages/types/src/schema/user.ts", "// scaffold:member", [`${permission("READ")},`, `${permission("WRITE")},`]],
  ["packages/types/src/schema/user.ts", "// scaffold:viewer", [`${permission("READ")},`]],
  ["services/core/src/routes/index.ts", "// scaffold:routes", [`routes.use("/${many.kebab}", ${one.camel}Routes);`]],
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
    "{/* scaffold:pages */}",
    [
      `{can(${permission("READ")}) && <Route path="/${many.kebab}" element={<${many.pascal}Page />} />}`,
      `{${canWrite} && <Route path="/${many.kebab}/new" element={<${one.pascal}FormPage />} />}`,
      `{${canWrite} && <Route path="/${many.kebab}/:id/edit" element={<${one.pascal}FormPage />} />}`,
    ],
  ],
  [
    "frontend/web/e2e/layout.spec.ts",
    "// scaffold:imports",
    [`import { mock${many.pascal} } from "./fixtures/${one.camel}";`],
  ],
  [
    "frontend/web/e2e/layout.spec.ts",
    "// scaffold:pages",
    [
      `{ path: "/${many.kebab}", ready: "Search ${many.text}" },`,
      `{ path: "/${many.kebab}/new", ready: "Title" },`,
    ],
  ],
  ["frontend/web/e2e/layout.spec.ts", "// scaffold:mocks", [`await mock${many.pascal}(page);`]],
];

const insertAbove = (source, marker, lines) => {
  const index = source.indexOf(marker);
  if (index === -1) fail(`Marker missing: ${marker.trim()}`);
  const indent = /[ \t]*$/.exec(source.slice(0, index))[0];
  return source.slice(0, index) + lines.map((line) => `${line}\n${indent}`).join("") + source.slice(index);
};

// Everything is prepared before anything is written, so a problem leaves no half-made entity.
for (const [file] of outputs) if (existsSync(path.join(ROOT, file))) fail(`${file} already exists. Nothing was written.`);
const changed = new Map();
for (const [file, marker, lines] of [...REGISTRATIONS, ...(isCursor ? [] : SCREEN_REGISTRATIONS)]) {
  changed.set(file, insertAbove(changed.get(file) ?? read(file), marker, lines));
}
for (const [file, source] of [...outputs, ...changed]) {
  mkdirSync(path.dirname(path.join(ROOT, file)), { recursive: true });
  writeFileSync(path.join(ROOT, file), source);
  console.log(`${changed.has(file) ? "updated" : "created"} ${file}`);
}

console.log(`
Next: change the starter fields (title, description, completed) in the type, contract, model, migration,
form, table and tests. Decide who may see which rows in getScope(). Then:
  pnpm --filter @services/core db:migrate && pnpm build && pnpm lint && pnpm check-types && pnpm test`);
if (isCursor) console.log("Build the screen with useCursorQuery and LoadMore; ActivityPage is the example.");
