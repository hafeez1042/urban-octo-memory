#!/usr/bin/env node
// Runs the browser tests affected by what is not on `main` yet, committed or not. For the web app: a feature's
// own specs plus the layout check when only features changed, everything when shared code changed.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const WEB = "frontend/web/";
const WEB_FILES =
  /^(frontend\/web\/(?!.*\.md$)|packages\/(ui|types)\/|(pnpm-lock\.yaml|docker\/nginx\.conf)$)/;
const CONSOLE_FILES = /^tools\/console\/(?!.*\.md$)/;

const git = (...args) =>
  execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
const hasMain = git("branch", "--list", "main").length > 0;
const base = hasMain ? git("merge-base", "HEAD", "main")[0] : "HEAD";
const changed = [
  ...new Set([...git("diff", "--name-only", base), ...git("ls-files", "--others", "--exclude-standard")]),
];

const specs = readdirSync(path.join(ROOT, WEB, "e2e")).filter((file) => file.endsWith(".spec.ts"));
const specsFor = (file) => {
  const feature = /^frontend\/web\/src\/features\/([^/]+)\//.exec(file)?.[1];
  if (feature) {
    const own = specs.filter((spec) => spec.startsWith(`${feature}.`));
    return own.length > 0 ? [...own, "layout.spec.ts"] : specs;
  }
  const spec = path.basename(file);
  return file.startsWith(`${WEB}e2e/`) && spec.endsWith(".spec.ts") ? [spec] : specs;
};

const run = (folder, ...args) => {
  const options = { cwd: path.join(ROOT, folder), stdio: "inherit", shell: process.platform === "win32" };
  const { status } = spawnSync("pnpm", args, options);
  if (status !== 0) process.exit(status ?? 1);
};

const selected = [...new Set(changed.filter((file) => WEB_FILES.test(file)).flatMap(specsFor))].filter(
  (spec) => existsSync(path.join(ROOT, WEB, "e2e", spec)),
);
const isConsoleChanged = changed.some((file) => CONSOLE_FILES.test(file));
console.log(
  `e2e-changed: ${[...selected, isConsoleChanged && "console"].filter(Boolean).join(", ") || "nothing to run"}`,
);

if (selected.length > 0) run(WEB, "exec", "playwright", "test", ...selected.map((spec) => `e2e/${spec}`));
if (isConsoleChanged) run("tools/console", "test:e2e");
