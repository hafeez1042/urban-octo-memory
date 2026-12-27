import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.resolve(import.meta.dirname, "../..");
const { ESLint } = createRequire(path.join(ROOT, "packages/eslint-config/package.json"))("eslint");

/** `file` decides which rules apply; it does not have to exist. */
const checkRules = async (folder, examples) => {
  const eslint = new ESLint({ cwd: path.join(ROOT, folder) });
  const wrong = [];
  for (const [expected, file, code] of examples) {
    const [{ messages }] = await eslint.lintText(`${code}\n`, { filePath: path.join(ROOT, folder, file) });
    const rules = messages.map(({ ruleId, message }) => ruleId ?? message);
    const found = rules.length === 0 ? "ok" : [...new Set(rules)].join(", ");
    if (found !== expected) wrong.push({ file, code: code.slice(0, 200), expected, found });
  }
  assert.deepEqual(wrong, []);
};

const IMPORT = "no-restricted-imports";
const SYNTAX = "no-restricted-syntax";
const PROPERTY = "no-restricted-properties";
const GLOBAL = "no-restricted-globals";

test("API: no layer can be skipped", async () => {
  const useModel = `import { Order } from "../models/order.model";\nexport const load = () => Order.findAll();`;
  const useDatabase = `import { sequelize } from "../config/database";\nexport const load = () => sequelize;`;
  const useRepository = `import { orders } from "../repositories/order.repository";\nexport const load = orders;`;
  const useService = `import { orders } from "../services/order.service";\nexport const load = orders;`;
  await checkRules("services/core", [
    ["ok", "src/repositories/a.repository.ts", useModel],
    ["ok", "src/repositories/a.repository.ts", useDatabase],
    ["ok", "src/repositories/a.repository.ts", useRepository],
    [IMPORT, "src/repositories/a.repository.ts", useService],
    ["ok", "src/services/a.service.ts", useRepository],
    ["ok", "src/services/a.service.ts", useService],
    [IMPORT, "src/services/a.service.ts", useModel],
    [IMPORT, "src/services/a.service.ts", useDatabase],
    [IMPORT, "src/services/a.service.ts", `import { Op } from "sequelize";\nexport const a = Op;`],
    ["ok", "src/controllers/a.controller.ts", useService],
    [IMPORT, "src/controllers/a.controller.ts", useRepository],
    [IMPORT, "src/controllers/a.controller.ts", useModel],
    [IMPORT, "src/routes/a.routes.ts", useService],
    [IMPORT, "src/routes/a.routes.ts", useDatabase],
    [IMPORT, "src/models/a.model.ts", useRepository],
    // Whatever is no layer goes through a service.
    ["ok", "src/middlewares/a.middleware.ts", useService],
    [IMPORT, "src/middlewares/a.middleware.ts", useModel],
    [IMPORT, "src/subscribers/a.ts", useRepository],
    [IMPORT, "src/jobs/a.ts", useDatabase],
    [IMPORT, "src/jobs/a.ts", `import { x } from "@repo/types/src/errors";\nexport const a = x;`],
  ]);
});

test("API: no raw SQL, no hard delete, no tables without a migration, settings in one place", async () => {
  const repository = (code) => [`src/repositories/a.repository.ts`, `export const a = (x) => ${code};`];
  await checkRules("services/core", [
    ["ok", ...repository(`x.query("select 1 where id = :id", { replacements: { id: x } })`)],
    [SYNTAX, ...repository("x.query(`select 1 where id = '${x}'`)")],
    ["ok", ...repository("x.query(`select 1\nwhere id = :id`, { replacements: { id: x } })")],
    [SYNTAX, ...repository(`x.query("select 1 where id = " + x)`)],
    [SYNTAX, ...repository("x.query({ query: `select '${x}'` })")],
    [
      SYNTAX,
      "src/repositories/a.repository.ts",
      "export const a = (db, x) => {\n  const sql = `select '${x}'`;\n  return db.query(sql);\n};",
    ],
    [SYNTAX, ...repository("x.literal(x)")],
    [
      SYNTAX,
      "src/repositories/a.repository.ts",
      `import { literal } from "sequelize";\nexport const a = literal;`,
    ],
    ["ok", "src/controllers/a.ts", `import * as z from "zod";\nexport const a = z.literal("x");`],
    ["ok", ...repository("x.destroy({ where: { id: x } })")],
    [SYNTAX, ...repository("x.destroy({ where: { id: x }, force: true })")],
    [
      SYNTAX,
      "src/server.ts",
      `import { sequelize } from "./config/database";\nexport const a = () => sequelize.sync();`,
    ],
    [
      SYNTAX,
      "src/repositories/a.ts",
      `import { Order } from "../models/order.model";\nexport const a = () => Order.sync();`,
    ],
    [SYNTAX, ...repository("x.model.sync({ alter: true })")],
    ["ok", ...repository("x.calendar.sync()")],
    ["ok", "src/config/env.ts", `export const a = process.env;`],
    [PROPERTY, "src/services/a.service.ts", `export const a = process.env.HOME;`],
    [PROPERTY, "src/services/a.service.ts", `export const a = process["env"].HOME;`],
    [PROPERTY, "src/services/a.service.ts", `const { env } = process;\nexport const a = env.HOME;`],
    [SYNTAX, "src/services/a.service.ts", `const a = 1;\nexport default a;`],
  ]);
});

test("web: components use hooks, features stay apart, and one UI library", async () => {
  const use = (name, from) => `import { ${name} } from "${from}";\nexport const a = ${name};`;
  await checkRules("frontend/web", [
    ["ok", "src/features/orders/OrdersPage.tsx", use("OrderTable", "./components/OrderTable")],
    ["ok", "src/features/orders/OrdersPage.tsx", use("useGetOrders", "@/queries/useGetOrders")],
    ["ok", "src/features/orders/components/OrderTable.tsx", use("label", "../labels")],
    [IMPORT, "src/features/orders/OrdersPage.tsx", use("UsersPage", "@/features/users/UsersPage")],
    [IMPORT, "src/features/orders/OrdersPage.tsx", use("UsersPage", "../users/UsersPage")],
    [IMPORT, "src/features/orders/components/OrderTable.tsx", use("UsersPage", "../../users/UsersPage")],
    [IMPORT, "src/features/orders/OrdersPage.tsx", use("orderService", "@/services/order.service")],
    [IMPORT, "src/features/orders/OrdersPage.tsx", use("request", "@/lib/http")],
    [IMPORT, "src/routes/AppRoutes.tsx", use("orderService", "@/services/order.service")],
    [IMPORT, "src/routes/AppRoutes.tsx", use("orderService", "../services/order.service")],
    [IMPORT, "src/routes/AppRoutes.tsx", use("orders", "@/services/orders")],
    // The screens of an entity called Service.
    ["ok", "src/routes/AppRoutes.tsx", use("ServicesPage", "@/features/services/ServicesPage")],
    [IMPORT, "src/hooks/useOrders.ts", use("orderService", "@/services/order.service")],
    ["ok", "src/queries/useGetOrders.ts", use("orderService", "@/services/order.service")],
    [IMPORT, "src/queries/useGetOrders.ts", use("useQuery", "@tanstack/react-query")],
    ["ok", "src/hooks/useQuery.ts", use("useQuery", "@tanstack/react-query")],
    [IMPORT, "src/features/orders/OrdersPage.tsx", use("Button", "@mui/material")],
    [IMPORT, "src/features/orders/OrdersPage.tsx", use("Dialog", "radix-ui")],
    [IMPORT, "src/App.tsx", use("Button", "antd/es/button")],
    [GLOBAL, "src/queries/useGetOrders.ts", `export const load = () => fetch("/api");`],
    [GLOBAL, "src/queries/useGetOrders.ts", `export const load = () => window.fetch("/api");`],
    [
      GLOBAL,
      "src/lib/token.ts",
      `export const keep = (token) => globalThis.localStorage.setItem("token", token);`,
    ],
    ["ok", "src/lib/http.ts", `export const load = () => fetch("/api");`],
  ]);
});

test("web and UI kit: no literal colours, no unescaped HTML", async () => {
  const show = (attributes) => [
    "src/patterns/A.tsx",
    `export const A = ({ x }) => <p ${attributes}>{x}</p>;`,
  ];
  const examples = [
    [
      "ok",
      ...show(`className="bg-card text-muted-foreground border-t-2 ring-1 grid-cols-[1fr_auto] shadow-sm"`),
    ],
    ["ok", ...show(`style={{ width: x }}`)],
    [
      "ok",
      "src/patterns/A.tsx",
      `export const A = () => <svg fill="none" stroke="currentColor" aria-hidden />;`,
    ],
    ...["bg-red-500", "hover:bg-red-500/50", "!bg-white", "text-black", "border-t-gray-200", "bg-[#f00]"].map(
      (name) => [SYNTAX, ...show(`className="p-2 ${name}"`)],
    ),
    [SYNTAX, ...show("className={`p-2 ${x} divide-gray-200`}")],
    [SYNTAX, ...show(`style={{ backgroundColor: x }}`)],
    [SYNTAX, ...show(`style={{ border: "1px solid #ff0000" }}`)],
    [SYNTAX, "src/patterns/A.tsx", `export const A = () => <svg fill="#ff0000" aria-hidden />;`],
    [SYNTAX, ...show(`dangerouslySetInnerHTML={{ __html: x }}`)],
    [SYNTAX, "src/lib/a.ts", `export const show = (element, html) => {\n  element.innerHTML = html;\n};`],
  ];
  await Promise.all([checkRules("frontend/web", examples), checkRules("packages/ui", examples)]);
});

test("web and UI kit: nothing that looks generated", async () => {
  const show = (attributes) => [
    "src/patterns/A.tsx",
    `export const A = ({ x }) => <p ${attributes}>{x}</p>;`,
  ];
  const page = (code) => ["src/patterns/A.tsx", `export const A = () => ${code};`];
  const fine = "p-4 text-sm w-64 rounded-md font-semibold tracking-tight transition-colors animate-spin";
  const variants = "min-[480px]:flex has-[>svg]:px-3 [&_svg]:size-4 grid-cols-[1fr_auto]";
  const examples = [
    ["ok", ...show(`className="${fine} ${variants}"`)],
    ...["mt-[13px]", "text-[13px]", "sm:-ml-[7px]", "rounded-t-[3px]", "shadow-[0_0_20px_var(--ring)]"].map(
      (name) => [SYNTAX, ...show(`className="p-2 ${name}"`)],
    ),
    ...[
      "bg-gradient-to-r",
      "bg-linear-to-r",
      "font-bold",
      "uppercase",
      "hover:italic",
      "tracking-widest",
    ].map((name) => [SYNTAX, ...show(`className="p-2 ${name}"`)]),
    ...["transition-all", "animate-pulse", "animate-ping"].map((name) => [
      SYNTAX,
      ...show(`className="${name}"`),
    ]),
    [SYNTAX, ...show("className={`p-2 ${x} uppercase`}")],
    // Signs and punctuation are no emoji.
    ["ok", ...page("<p>⋯ … “Saved” → ✓ × © ™</p>")],
    [SYNTAX, ...page("<p>Saved 🚀</p>")],
    [SYNTAX, ...page(`<p title="✨ New">New</p>`)],
    [SYNTAX, "src/lib/a.ts", "export const a = (x: string) => `${x} ⚠️`;"],
    [SYNTAX, ...page("<p>Saved!</p>")],
    [SYNTAX, ...page(`<input aria-label="Search" placeholder="Search anything!" />`)],
    ["ok", ...show("hidden={!x}")],
    ["ok", ...page("<Button>Create order</Button>")],
    ["ok", ...page("<StatusBadge>OK</StatusBadge>")],
    ["ok", ...page(`<Radio label="Yes" />`)],
    ...["Submit", "OK", " Yes ", "Click here"].map((name) => [SYNTAX, ...page(`<Button>${name}</Button>`)]),
    ["ok", ...page(`<Link to="/orders/1">View order</Link>`)],
    ...["Click here", "Read more", " here "].map((name) => [SYNTAX, ...page(`<Link to="/a">${name}</Link>`)]),
    [SYNTAX, ...page(`<a href="/a">Learn more</a>`)],
    [SYNTAX, ...page(`<FormActions submitLabel="Submit" />`)],
    [SYNTAX, ...page(`<ConfirmDialog confirmLabel="Yes" />`)],
  ];
  await Promise.all([checkRules("frontend/web", examples), checkRules("packages/ui", examples)]);
  const use = (from) => [
    "src/features/orders/A.tsx",
    `import { Icon } from "${from}";\nexport const a = Icon;`,
  ];
  await checkRules("frontend/web", [
    ["ok", ...use("lucide-react")],
    [IMPORT, ...use("react-icons/fa")],
    [IMPORT, ...use("@heroicons/react/24/outline")],
  ]);
});

test("files, functions and nesting stay small", async () => {
  const lines = (count) => Array.from({ length: count }, (_, index) => `  add(${index});`).join("\n");
  const body = (count) => `export const a = (add) => {\n${lines(count)}\n};`;
  const examples = [
    ["ok", "src/lib/a.ts", body(80)],
    ["max-lines-per-function", "src/lib/a.ts", body(95)],
    ["ok", "tests/a.test.ts", body(95)],
    ["max-lines", "tests/a.test.ts", body(300)],
    ["max-params", "src/lib/a.ts", `export const a = (b, c, d, e, f) => [b, c, d, e, f];`],
    [
      "max-depth",
      "src/lib/a.ts",
      `export const a = (x) => {\n  ${"if (x) { ".repeat(4)}x();${" }".repeat(4)}\n};`,
    ],
    ["no-console", "src/lib/a.ts", `export const a = () => console.log(1);`],
    ["@typescript-eslint/no-explicit-any", "src/lib/a.ts", `export const a = (x: any) => String(x);`],
  ];
  const folders = ["services/core", "frontend/web", "packages/types", "packages/backend", "packages/ui"];
  await Promise.all(folders.map((folder) => checkRules(folder, examples)));
});
