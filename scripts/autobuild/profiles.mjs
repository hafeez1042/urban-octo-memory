// Claude accounts: which one is free, and until when the others are limited.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LOGS, log, readJson, ROOT } from "./shared.mjs";

const PROFILES_FILE = path.join(ROOT, "autobuild.profiles.json");
const PROFILE_LIMITS = path.join(LOGS, "profile-limits.json");
const DEFAULT_CONFIG_DIR = path.join(os.homedir(), ".claude");
const DEFAULT_LIMIT_SLEEP_MS = 30 * 60_000;
const OVERLOADED_SLEEP_MS = 3 * 60_000;
// "You've hit your weekly limit", "5-hour limit reached", "You're out of extra usage" and so on.
const LIMIT =
  /(usage|session|weekly|hour|hit your)\b.{0,20}\blimit|out of (extra )?usage|rate.?limit|quota|\b429\b/i;

const expandHome = (p) => path.resolve(p.replace(/^~(?=$|[\\/])/, os.homedir()));
export const profileName = (p) => path.basename(p);

export function loadProfiles() {
  const list = readJson(PROFILES_FILE)?.profiles ?? [DEFAULT_CONFIG_DIR];
  const dirs = list.map(expandHome).filter((p) => {
    if (fs.existsSync(p)) return true;
    log(`profile dir not found, skipping: ${p}`);
    return false;
  });
  if (!dirs.length) throw new Error(`No usable profiles in ${PROFILES_FILE}`);
  return dirs;
}

const readLimits = () => readJson(PROFILE_LIMITS) ?? {};

export function markLimited(profile, resetAt) {
  fs.writeFileSync(
    PROFILE_LIMITS,
    JSON.stringify({ ...readLimits(), [profile]: resetAt.toISOString() }, null, 2),
  );
}

// Stays on the current profile while it is free, otherwise the first free one in file order.
export function pickProfile(profiles, current) {
  const limits = readLimits();
  const freeAt = (p) => (limits[p] ? new Date(limits[p]).getTime() : 0);
  const now = Date.now();
  const ordered = profiles.includes(current) ? [current, ...profiles.filter((p) => p !== current)] : profiles;
  const free = ordered.find((p) => freeAt(p) <= now);
  if (free) return { profile: free, waitMs: 0 };
  const soonest = [...profiles].sort((a, b) => freeAt(a) - freeAt(b))[0];
  return { profile: soonest, waitMs: freeAt(soonest) - now };
}

// The default dir must run with CLAUDE_CONFIG_DIR unset: its state lives in ~/.claude.json,
// which CLAUDE_CONFIG_DIR=~/.claude would not find.
export function profileEnv(profile) {
  const env = { ...process.env };
  if (profile === DEFAULT_CONFIG_DIR) delete env.CLAUDE_CONFIG_DIR;
  else env.CLAUDE_CONFIG_DIR = profile;
  return env;
}

function nextClockTime(hour, minute, meridiem) {
  let h = meridiem ? hour % 12 : hour;
  if (meridiem?.toLowerCase() === "pm") h += 12;
  const t = new Date();
  t.setHours(h, minute, 0, 0);
  if (t <= new Date()) t.setDate(t.getDate() + 1);
  return t;
}

// Only called on a failed run, so feature code that mentions "rate limit" can't trigger it.
// "account" limits belong to one profile (switch); "overloaded" is server-wide (just wait).
export function detectLimit(text) {
  const epoch = text.match(/limit reached\|(\d{10})/i);
  if (epoch) return { kind: "account", resetAt: new Date(Number(epoch[1]) * 1000) };
  const clock = text.match(/resets?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (clock && /limit/i.test(text))
    return { kind: "account", resetAt: nextClockTime(Number(clock[1]), Number(clock[2] ?? 0), clock[3]) };
  if (/overloaded|529/i.test(text))
    return { kind: "overloaded", resetAt: new Date(Date.now() + OVERLOADED_SLEEP_MS) };
  if (LIMIT.test(text)) return { kind: "account", resetAt: new Date(Date.now() + DEFAULT_LIMIT_SLEEP_MS) };
  return null;
}
