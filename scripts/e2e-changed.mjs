#!/usr/bin/env node
// Runs the Playwright specs affected by uncommitted changes: a feature's own specs plus the layout
// check when only features changed, everything when shared code changed.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const WEB = "frontend/web/";
const SHARED = /^(frontend\/web\/(?!.*\.md$)|packages\/(ui|types)\/|pnpm-lock\.yaml$)/;

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
const changed = [
  ...new Set([...git("diff", "--name-only", "HEAD"), ...git("ls-files", "--others", "--exclude-standard")]),
].filter((file) => SHARED.test(file));

if (changed.length === 0) {
  console.log("e2e-changed: no web changes, nothing to run");
  process.exit(0);
}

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

const selected = [...new Set(changed.flatMap(specsFor))].filter((spec) =>
  existsSync(path.join(ROOT, WEB, "e2e", spec)),
);
console.log(`e2e-changed: ${selected.join(", ")}`);
const { status } = spawnSync("pnpm", ["exec", "playwright", "test", ...selected.map((spec) => `e2e/${spec}`)], {
  cwd: path.join(ROOT, WEB),
  stdio: "inherit",
  shell: process.platform === "win32",
});
process.exit(status ?? 1);
