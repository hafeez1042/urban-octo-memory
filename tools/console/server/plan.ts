import fs from "node:fs";
import path from "node:path";
import type { IPlan, IPlanTask } from "../shared/types.ts";
import { PM_DIR } from "./paths.ts";
import { readJson } from "./store.ts";

const file = (name: string) => path.join(PM_DIR, name);

/** Progress of `pnpm autobuild` / `/build`. Read only: the build agent owns these files. */
export const readPlan = (): IPlan | null => {
  if (!fs.existsSync(file("tasks.json"))) return null;
  const { tasks = [] } = readJson<{ tasks?: IPlanTask[] }>(file("tasks.json"), {});
  const { phase = "init" } = readJson<{ phase?: string }>(file("state.json"), {});
  const blocked = fs.existsSync(file("BLOCKED.md")) ? fs.readFileSync(file("BLOCKED.md"), "utf8") : null;
  return {
    phase,
    blocked,
    tasks: tasks.map(({ id, title, status, blockedReason }) => ({ id, title, status, blockedReason })),
  };
};
