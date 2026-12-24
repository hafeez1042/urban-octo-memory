import fs from "node:fs";
import { UserError } from "./errors.ts";
import { createLine } from "./line.ts";
import { ROOT } from "./paths.ts";
import { run, type IRunOptions } from "./process.ts";

const ERROR_LENGTH = 400;
/** Long, because git also runs the project's own hooks, and those may run its tests. */
const GIT_MINUTES = 60;

type IGitOptions = Partial<Pick<IRunOptions, "cwd" | "env" | "signal">>;

const runGit = (args: string[], options: IGitOptions = {}) =>
  run("git", args, { cwd: ROOT, minutes: GIT_MINUTES, ...options });

const failure = ([command]: string[], output: string) =>
  new UserError(`git ${command} failed: ${output.trim().slice(-ERROR_LENGTH)}`);

export const git = async (args: string[], options?: IGitOptions) => {
  const { code, output, stdout } = await runGit(args, options);
  if (code !== 0) throw failure(args, output);
  return stdout.trim();
};

export const currentBranch = () => git(["branch", "--show-current"]);

const exists = async (ref: string) => {
  const { code } = await runGit(["rev-parse", "--verify", "--quiet", ref]);
  return code === 0;
};

/** Exactly this name, and nothing that git would only find by it. */
export const hasBranch = async (name: string) => {
  const { code } = await runGit(["show-ref", "--verify", "--quiet", `refs/heads/${name}`]);
  return code === 0;
};

/** Git locks the repository while it changes it, so tasks that start together take turns. */
const inTurn = createLine();

/** Only this folder. `git worktree prune` would also forget those on a drive that is not connected now. */
const discard = async (folder: string) => {
  // Not left to git, which cannot remove the long paths of packages on Windows.
  await fs.promises.rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  // Fails when git does not know the folder, which is just as good. Forced twice, because git locks a
  // folder while it makes it, and that stays when it was cut short.
  await runGit(["worktree", "remove", "--force", "--force", folder]);
};

/** A folder is made under another name, so one with the right name is always complete. */
const unfinishedOf = (folder: string) => `${folder}.new`;

const discardAll = async (folder: string) => {
  await discard(unfinishedOf(folder));
  await discard(folder);
};

export interface IWorktree {
  folder: string;
  branch: string;
  /** The branch the work starts from. Without one, or when it is gone: whatever is checked out. */
  base?: string;
  signal: AbortSignal;
}

/** Each task gets its own folder and branch, which lets tasks run side by side. Returns whether it is new. */
export const createWorktree = ({ folder, branch, base, signal }: IWorktree) => {
  const create = async () => {
    if (fs.existsSync(folder)) return false;
    if (!(await exists("HEAD")))
      throw new UserError("Commit something first: a task starts from the last commit.");
    const unfinished = unfinishedOf(folder);
    await discardAll(folder);
    const start = base && (await hasBranch(base)) ? `refs/heads/${base}` : "HEAD";
    const isKnown = await hasBranch(branch);
    const what = isKnown ? [unfinished, branch] : ["--no-track", "-b", branch, unfinished, start];
    await git(["worktree", "add", ...what], { signal });
    await git(["worktree", "move", unfinished, folder]);
    return true;
  };
  return inTurn(create, { signal });
};

export const removeWorktree = (folder: string) => inTurn(() => discardAll(folder));

/** Files that were changed and not committed. */
export const hasChanges = async (folder: string) =>
  (await git(["status", "--porcelain"], { cwd: folder })) !== "";

const MESSAGE_LENGTH = 72;
/** `Add`, but also `API` and `URLs`. */
const CAPITALS_IN_FRONT = /^\p{Lu}+(?=s?(?!\p{L}))|^\p{Lu}/u;

/** In the form that most projects ask for: small letters in front, short, and no full stop. */
export const toCommitMessage = (id: string, title: string) => {
  const start = `feat(${id.toLowerCase()}): `;
  const length = MESSAGE_LENGTH - start.length;
  const subject = title.replace(CAPITALS_IN_FRONT, (capitals) => capitals.toLowerCase());
  const words = subject.length > length ? subject.slice(0, length + 1).replace(/\s\S*$/, "") : subject;
  return start + words.slice(0, length).replace(/[.\s]+$/, "");
};

/** How `git commit` ends when a hook of the project said no. Its own problems end otherwise. */
const REFUSED = 1;

export interface ICommitResult {
  isMade: boolean;
  /** What the hook said. */
  refusal?: string;
}

export const commitAll = async (
  folder: string,
  message: string,
  signal: AbortSignal,
): Promise<ICommitResult> => {
  const options = { cwd: folder, signal };
  await git(["add", "-A"], options);
  if (!(await hasChanges(folder))) return { isMade: false };
  const command = ["commit", "-m", message];
  const { code, output } = await runGit(command, options);
  if (code === REFUSED) return { isMade: false, refusal: output.trim() };
  if (code !== 0) throw failure(command, output);
  return { isMade: true };
};

/** Numbers of task branches, here and on remotes, so that a number is never used twice. */
export const branchNumbers = async () => {
  const refs = await git(["for-each-ref", "--format=%(refname)", "refs/heads/task", "refs/remotes"]);
  return [...refs.matchAll(/\/task\/c-(\d+)/g)].map((match) => Number(match[1]));
};
