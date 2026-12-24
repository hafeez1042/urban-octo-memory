import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./paths.ts";
import { readJson } from "./store.ts";

/** By the lock file it leaves: how a project's own tools are installed and run. */
const PACKAGE_MANAGERS = [
  { name: "pnpm", lockFile: "pnpm-lock.yaml", install: "pnpm install --frozen-lockfile --prefer-offline" },
  { name: "yarn", lockFile: "yarn.lock", install: "yarn install --frozen-lockfile" },
  { name: "bun", lockFile: "bun.lock", install: "bun install --frozen-lockfile" },
  { name: "npm", lockFile: "package-lock.json", install: "npm ci --prefer-offline" },
] as const;

/** Undefined for a project without packages, which needs no installation. */
export const packageManagerOf = (folder: string) =>
  PACKAGE_MANAGERS.find(({ lockFile }) => fs.existsSync(path.join(folder, lockFile)));

/** From quick to slow, so a mistake is found early. */
const CHECKS = [
  "build",
  "lint",
  "check-types",
  "typecheck",
  "type-check",
  "test",
  "test:e2e:changed",
  "test:e2e",
];

/** Whatever the project calls its own checks. Changed ones are kept in the settings. */
export const findChecks = () => {
  const { scripts = {} } = readJson<{ scripts?: Record<string, string> }>(
    path.join(ROOT, "package.json"),
    {},
  );
  const { name } = packageManagerOf(ROOT) ?? { name: "npm" };
  // `npm init` leaves a test that always fails.
  const found = CHECKS.filter((script) => scripts[script] && !scripts[script].includes("no test specified"));
  // The browser tests of what changed are enough, where a project can tell.
  return found
    .filter((script) => script !== "test:e2e" || !found.includes("test:e2e:changed"))
    .map((script) => `${name} run ${script}`);
};
