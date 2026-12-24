import path from "node:path";

/** `CONSOLE_ROOT` points tests at a throwaway repository. */
export const ROOT = process.env.CONSOLE_ROOT ?? path.resolve(import.meta.dirname, "../../..");
export const PM_DIR = path.join(ROOT, ".pm");
export const DATA_DIR = path.join(PM_DIR, "console");
/** Outside the repository, so a worktree does not inherit its tooling or files. */
export const WORKTREES_DIR = path.join(path.dirname(ROOT), `${path.basename(ROOT)}-worktrees`);

/** On Windows the same path may be written with other capitals; VS Code writes `c:` for `C:`. */
export const toComparable = (value: string) => (process.platform === "win32" ? value.toLowerCase() : value);

export const isInProject = (folder: string) =>
  toComparable(folder + path.sep).startsWith(toComparable(ROOT + path.sep));
