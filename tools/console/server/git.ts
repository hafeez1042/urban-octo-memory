import fs from "node:fs";
import path from "node:path";
import { UserError } from "./errors.ts";
import { ROOT, WORKTREES_DIR } from "./paths.ts";
import { run } from "./process.ts";

const ERROR_LENGTH = 400;

export const git = async (args: string[], cwd = ROOT, env?: Record<string, string>) => {
  const { code, output } = await run("git", args, { cwd, env });
  if (code !== 0) throw new UserError(`git ${args[0]} failed: ${output.trim().slice(-ERROR_LENGTH)}`);
  return output.trim();
};

export const currentBranch = () => git(["branch", "--show-current"]);

/** Each task gets its own folder and branch, which is what lets tasks run side by side. */
export const createWorktree = async (id: string, branch: string) => {
  const folder = path.join(WORKTREES_DIR, id);
  if (!fs.existsSync(folder)) await git(["worktree", "add", "-b", branch, folder, "HEAD"]);
  return folder;
};

export const removeWorktree = async (folder: string) => {
  if (fs.existsSync(folder)) await git(["worktree", "remove", "--force", folder]);
};

/** Returns false when there was nothing to commit. */
export const commitAll = async (folder: string, message: string) => {
  await git(["add", "-A"], folder);
  if ((await git(["status", "--porcelain"], folder)) === "") return false;
  await git(["commit", "-m", message], folder);
  return true;
};
