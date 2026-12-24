#!/usr/bin/env node
// Runs the `build` agent headless in a loop until .pm/state.json says "done".
// Survives usage limits (sleeps until the reset time) and crashes (retries with backoff).
// Every session resumes from .pm/, so rerunning this command after any failure continues.
//
//   pnpm autobuild                                    # uses .pm/config.json, asks if missing
//   pnpm autobuild --plan <p> --schema <p> --ui <p>   # first run
//   pnpm autobuild --once                             # a single session, no loop
//
// Accounts: list Claude config dirs in autobuild.profiles.json (see .example). On a usage
// limit the runner switches to the next free profile; when all are limited it sleeps until
// the earliest reset. The file is re-read before every session, so it can be edited live.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { detectLimit, loadProfiles, markLimited, pickProfile, profileName } from "./autobuild/profiles.mjs";
import { runSession } from "./autobuild/session.mjs";
import { log, LOGS, PM, readJson, ROOT } from "./autobuild/shared.mjs";

const CONFIG = path.join(PM, "config.json");
const STATE = path.join(PM, "state.json");
const TASKS = path.join(PM, "tasks.json");
const BLOCKED = path.join(PM, "BLOCKED.md");
const LOCK = path.join(PM, "autobuild.lock");

const MAX_FAILURES = 5;
const MAX_STALLS = 3;

// Wall-clock wait in short ticks: Node timers stop while the machine is suspended.
const sleep = async (ms) => {
  const until = Date.now() + ms;
  while (Date.now() < until) await new Promise((r) => setTimeout(r, Math.min(30_000, until - Date.now())));
};
function parseArgs(argv) {
  const args = { once: false, inputs: {} };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--") continue;
    if (a === "--once") args.once = true;
    else if (["--plan", "--schema", "--ui"].includes(a)) args.inputs[a.slice(2)] = argv[++i];
    else positional.push(a);
  }
  ["plan", "schema", "ui"].forEach((k, i) => {
    if (!args.inputs[k] && positional[i]) args.inputs[k] = positional[i];
  });
  return args;
}

async function resolveInputs(given) {
  const config = readJson(CONFIG) ?? {};
  const inputs = { ...(config.inputs ?? {}), ...given };
  const missing = ["plan", "schema", "ui"].filter((k) => !inputs[k]);
  if (missing.length && process.stdin.isTTY) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const labels = { plan: "Implementation plan", schema: "DB schema", ui: "UI reference HTML" };
    for (const k of missing)
      inputs[k] = (await rl.question(`${labels[k]} path: `)).trim().replace(/^"|"$/g, "");
    rl.close();
  }
  const stillMissing = ["plan", "schema", "ui"].filter((k) => !inputs[k]);
  if (stillMissing.length)
    throw new Error(`Missing inputs: ${stillMissing.join(", ")}. Pass --plan --schema --ui.`);
  for (const [k, p] of Object.entries(inputs)) {
    if (!fs.existsSync(path.resolve(ROOT, p))) throw new Error(`${k} file not found: ${p}`);
  }
  // The agent copies these into docs/ and rewrites config.json with repo paths.
  fs.writeFileSync(CONFIG, JSON.stringify({ ...config, inputs }, null, 2));
  return inputs;
}

function acquireLock() {
  const existing = readJson(LOCK);
  if (existing?.pid) {
    try {
      process.kill(existing.pid, 0);
      throw new Error(`Another autobuild is running (pid ${existing.pid}). Delete ${LOCK} if it is stale.`);
    } catch (e) {
      if (e.code !== "ESRCH") throw e;
    }
  }
  fs.writeFileSync(LOCK, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
}

const releaseLock = () => fs.rmSync(LOCK, { force: true });

// Progress = new commits or task-state changes. Used to tell a stall from real work.
function progressMarker() {
  const head = fs.existsSync(path.join(ROOT, ".git/HEAD"))
    ? fs.readFileSync(path.join(ROOT, ".git/HEAD"), "utf8").trim()
    : "";
  const ref = head.startsWith("ref: ") ? path.join(ROOT, ".git", head.slice(5)) : null;
  const sha = ref && fs.existsSync(ref) ? fs.readFileSync(ref, "utf8").trim() : head;
  const tasks = fs.existsSync(TASKS) ? fs.readFileSync(TASKS, "utf8") : "";
  return `${sha}:${tasks.length}:${tasks.split('"done"').length}`;
}

async function main() {
  fs.mkdirSync(LOGS, { recursive: true });
  const args = parseArgs(process.argv.slice(2));
  const inputs = await resolveInputs(args.inputs);
  acquireLock();
  process.on("exit", releaseLock);
  process.on("SIGINT", () => {
    log("interrupted — rerun `pnpm autobuild` to continue");
    process.exit(130);
  });

  let failures = 0;
  let stalls = 0;
  let runNo = (readJson(STATE)?.runCount ?? 0) + 1;
  let current = null;

  while (true) {
    if (readJson(STATE)?.phase === "done") return log("build complete — see .pm/FINAL_REPORT.md");
    if (fs.existsSync(BLOCKED)) {
      console.log(fs.readFileSync(BLOCKED, "utf8"));
      log("blocked — fix the above, delete .pm/BLOCKED.md, rerun `pnpm autobuild`");
      process.exitCode = 2;
      return;
    }

    const pick = pickProfile(loadProfiles(), current);
    if (pick.waitMs > 0) {
      const wait = pick.waitMs + 60_000;
      log(`all profiles limited — sleeping until ${new Date(Date.now() + wait).toLocaleString()}`);
      await sleep(wait);
      continue;
    }
    if (pick.profile !== current) log(`using profile ${profileName(pick.profile)}`);
    current = pick.profile;

    const before = progressMarker();
    log(`starting session #${runNo} [${profileName(current)}]`);
    const { failed, errorText, marker } = await runSession(runNo++, inputs, current);
    const progressed = progressMarker() !== before;

    if (marker === "COMPLETE" && readJson(STATE)?.phase === "done") continue;
    if (marker === "BLOCKED") continue; // loop top prints BLOCKED.md

    if (failed) {
      const limit = detectLimit(errorText);
      if (limit?.kind === "account") {
        markLimited(current, limit.resetAt);
        log(`usage limit on ${profileName(current)} until ${limit.resetAt.toLocaleString()} — switching`);
        continue;
      }
      if (limit) {
        log(`API overloaded — retrying at ${limit.resetAt.toLocaleString()}`);
        await sleep(Math.max(limit.resetAt.getTime() - Date.now(), 0));
        continue;
      }
      failures = progressed ? 1 : failures + 1;
      if (failures >= MAX_FAILURES)
        throw new Error(`${failures} failed sessions in a row without progress. See .pm/logs/.`);
      const backoff = Math.min(60_000 * 2 ** (failures - 1), 15 * 60_000);
      log(`session failed (${failures}/${MAX_FAILURES}) — retrying in ${Math.round(backoff / 1000)}s`);
      await sleep(backoff);
      continue;
    }

    failures = 0;
    stalls = progressed ? 0 : stalls + 1;
    if (stalls >= MAX_STALLS)
      throw new Error(`${stalls} sessions ended without progress. Check .pm/STATUS.md and .pm/logs/.`);
    if (args.once) return log("--once: stopping after one session");
  }
}

main().catch((err) => {
  console.error(`[autobuild] ${err.message}`);
  process.exitCode = 1;
});
