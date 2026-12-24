import fs from "node:fs";
import path from "node:path";
import * as z from "zod";
import type { IPlan } from "../shared/types.ts";
import { PM_DIR } from "./paths.ts";

const TASKS = path.join(PM_DIR, "tasks.json");
const BLOCKED = path.join(PM_DIR, "BLOCKED.md");

const planSchema = z.object({
  tasks: z.array(
    z.object({ id: z.string(), title: z.string(), status: z.string(), blockedReason: z.string().nullish() }),
  ),
});

let latest: IPlan | null = null;

/**
 * Progress of a build agent, in projects that have one. Read only: the agent owns these files, and may
 * be halfway writing one. Then the plan stays as it was.
 */
export const readPlan = (): IPlan | null => {
  if (!fs.existsSync(TASKS)) return (latest = null);
  try {
    const { tasks } = planSchema.parse(JSON.parse(fs.readFileSync(TASKS, "utf8")));
    latest = { tasks, blocked: fs.existsSync(BLOCKED) ? fs.readFileSync(BLOCKED, "utf8") : null };
  } catch {
    // Read again with the next request.
  }
  return latest;
};
