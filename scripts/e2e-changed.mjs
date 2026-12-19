#!/usr/bin/env node
// Runs only the Playwright specs affected by uncommitted changes (vs HEAD, untracked included).
// Full-suite regression is left to the plan's e2e checkpoint tasks and the final gate.
import { execSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = execSync("git rev-parse --show-toplevel").toString().trim();
const WEB = "frontend/web";
const E2E_DIR = path.join(ROOT, WEB, "e2e");

if (!existsSync(E2E_DIR)) {
  console.log("e2e-changed: no frontend/web/e2e yet, nothing to run");
  process.exit(0);
}

const git = (args) => execSync(`git ${args}`, { cwd: ROOT }).toString().split("\n").filter(Boolean);
const changed = [...new Set([...git("diff --name-only HEAD"), ...git("ls-files --others --exclude-standard")])]
  .filter((f) => f.startsWith(`${WEB}/`))
  .map((f) => f.slice(WEB.length + 1));

const specs = readdirSync(E2E_DIR, { recursive: true })
  .map((f) => `e2e/${f.split(path.sep).join("/")}`)
  .filter((f) => f.endsWith(".spec.ts") && !f.endsWith(".fullstack.spec.ts"));
const specText = Object.fromEntries(specs.map((s) => [s, readFileSync(path.join(ROOT, WEB, s), "utf8")]));

const selected = new Set();
const forFeature = (name) => specs.filter((s) => {
  const base = path.basename(s);
  return base === `${name}.spec.ts` || base.startsWith(`${name}.`);
});
const referencing = (name) => specs.filter((s) => specText[s].includes(name));
const smoke = specs.filter((s) => path.basename(s).startsWith("smoke"));

const SHARED = /^(src\/(App\.tsx|main\.tsx|components|providers|routes|styles|lib|hooks)\/?|playwright\.config|index\.html|vite\.config)/;

for (const f of changed) {
  if (f.startsWith("e2e/") && f.endsWith(".spec.ts")) {
    if (existsSync(path.join(ROOT, WEB, f))) selected.add(f);
    continue;
  }
  const feature = f.match(/^src\/features\/([^/]+)\//);
  if (feature) {
    forFeature(feature[1]).forEach((s) => selected.add(s));
    continue;
  }
  if (f.startsWith("e2e/") || /^src\/(mocks|queries|mutations|services|types|errors)\//.test(f)) {
    const name = path.basename(f).replace(/\.(tsx?|json)$/, "").replace(/\.service$/, "");
    referencing(name).forEach((s) => selected.add(s));
    if (f.startsWith("e2e/")) smoke.forEach((s) => selected.add(s));
    continue;
  }
  if (SHARED.test(f)) smoke.forEach((s) => selected.add(s));
}

const list = [...selected].sort();
if (!list.length) {
  console.log("e2e-changed: no affected specs");
  process.exit(0);
}

console.log(`e2e-changed: running ${list.length} spec(s):\n  ${list.join("\n  ")}`);
const r = spawnSync("pnpm", ["--filter", "@frontend/web", "exec", "playwright", "test", ...list, ...process.argv.slice(2)], {
  cwd: ROOT,
  stdio: "inherit",
});
process.exit(r.status ?? 1);
