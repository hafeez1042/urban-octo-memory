import fs from "node:fs";
import path from "node:path";

/** The repository that holds this folder, or the folder itself when there is none. */
const repositoryOf = (folder: string) => {
  for (let current = folder; ; current = path.dirname(current)) {
    if (fs.existsSync(path.join(current, ".git"))) return current;
    if (current === path.dirname(current)) return folder;
  }
};

/** The project: wherever the console was started in it. */
export const ROOT = repositoryOf(process.cwd());
export const PM_DIR = path.join(ROOT, ".pm");
export const DATA_DIR = path.join(PM_DIR, "console");
/** Outside the repository, so a worktree does not inherit its tooling or files. */
export const WORKTREES_DIR = path.join(path.dirname(ROOT), `${path.basename(ROOT)}-worktrees`);

/** On Windows the same path may be written with other capitals; VS Code writes `c:` for `C:`. */
export const toComparable = (value: string) => (process.platform === "win32" ? value.toLowerCase() : value);

export const isInProject = (folder: string) =>
  toComparable(folder + path.sep).startsWith(toComparable(ROOT + path.sep));
