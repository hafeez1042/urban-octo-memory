import fs from "node:fs";
import { UserError } from "./errors.ts";
import { ROOT } from "./paths.ts";
import { run } from "./process.ts";

const ERROR_LENGTH = 400;

export const git = async (args: string[], cwd = ROOT, env?: Record<string, string>) => {
  const { code, output } = await run("git", args, { cwd, env });
  if (code !== 0) throw new UserError(`git ${args[0]} failed: ${output.trim().slice(-ERROR_LENGTH)}`);
  return output.trim();
};

export const currentBranch = () => git(["branch", "--show-current"]);

const exists = async (ref: string) => {
  const { code } = await run("git", ["rev-parse", "--verify", "--quiet", ref], { cwd: ROOT });
  return code === 0;
};

let turn: Promise<unknown> = Promise.resolve();
/** Git locks the repository while it changes it, so tasks that start together take turns. */
const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const result = turn.then(work);
  turn = result.catch(() => undefined);
  return result;
};

const removeFolder = (folder: string) =>
  fs.promises.rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

/** Each task gets its own folder and branch, which is what lets tasks run side by side. */
export const createWorktree = (folder: string, branch: string) =>
  inTurn(async () => {
    if (fs.existsSync(folder)) return;
    if (!(await exists("HEAD"))) throw new UserError("Commit something first: a task starts from the last commit.");
    // Made under another name, so a folder with the right name is always complete.
    const unfinished = `${folder}.new`;
    await removeFolder(unfinished);
    await git(["worktree", "prune"]);
    const isKnown = await exists(`refs/heads/${branch}`);
    await git(["worktree", "add", ...(isKnown ? [unfinished, branch] : ["-b", branch, unfinished, "HEAD"])]);
    await git(["worktree", "move", unfinished, folder]);
  });

export const removeWorktree = (folder: string) =>
  inTurn(async () => {
    await removeFolder(folder);
    await git(["worktree", "prune"]);
  });

/** Returns false when there was nothing to commit. */
export const commitAll = async (folder: string, message: string) => {
  await git(["add", "-A"], folder);
  if ((await git(["status", "--porcelain"], folder)) === "") return false;
  await git(["commit", "-m", message], folder);
  return true;
};

/** Numbers of task branches, here and on remotes, so that a number is never used twice. */
export const branchNumbers = async () => {
  const refs = await git(["for-each-ref", "--format=%(refname)", "refs/heads/task", "refs/remotes"]);
  return [...refs.matchAll(/\/task\/c-(\d+)/g)].map((match) => Number(match[1]));
};
