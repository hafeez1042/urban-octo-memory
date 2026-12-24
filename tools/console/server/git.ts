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

/** Only this folder. `git worktree prune` would also forget those on a drive that is not connected now. */
const discard = async (folder: string) => {
  // Not left to git, which cannot remove the long paths of packages on Windows.
  await fs.promises.rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  // Fails when git does not know the folder, which is just as good.
  await run("git", ["worktree", "remove", "--force", folder], { cwd: ROOT });
};

export interface IWorktree {
  folder: string;
  branch: string;
  /** The branch the work starts from. Without one, or when it is gone: whatever is checked out. */
  base?: string;
}

/** Each task gets its own folder and branch, which lets tasks run side by side. Returns whether it is new. */
export const createWorktree = ({ folder, branch, base }: IWorktree) =>
  inTurn(async () => {
    if (fs.existsSync(folder)) return false;
    if (!(await exists("HEAD")))
      throw new UserError("Commit something first: a task starts from the last commit.");
    // Made under another name, so a folder with the right name is always complete.
    const unfinished = `${folder}.new`;
    await discard(unfinished);
    await discard(folder);
    const start = base && (await exists(`refs/heads/${base}`)) ? `refs/heads/${base}` : "HEAD";
    const isKnown = await exists(`refs/heads/${branch}`);
    const what = isKnown ? [unfinished, branch] : ["--no-track", "-b", branch, unfinished, start];
    await git(["worktree", "add", ...what]);
    await git(["worktree", "move", unfinished, folder]);
    return true;
  });

export const removeWorktree = (folder: string) => inTurn(() => discard(folder));

/** Files that were changed and not committed. */
export const hasChanges = async (folder: string) => (await git(["status", "--porcelain"], folder)) !== "";

/** Returns false when there was nothing to commit. */
export const commitAll = async (folder: string, message: string) => {
  await git(["add", "-A"], folder);
  if (!(await hasChanges(folder))) return false;
  await git(["commit", "-m", message], folder);
  return true;
};

/** Numbers of task branches, here and on remotes, so that a number is never used twice. */
export const branchNumbers = async () => {
  const refs = await git(["for-each-ref", "--format=%(refname)", "refs/heads/task", "refs/remotes"]);
  return [...refs.matchAll(/\/task\/c-(\d+)/g)].map((match) => Number(match[1]));
};
