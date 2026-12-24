/** Said with every build and fix. */
export const WORK_RULES =
  "Follow CLAUDE.md and the rules it names. Include the tests the change needs. Do not commit, push or switch branch: " +
  "the console does that. Do not use git stash: it is shared with the person's own folder. If you cannot continue " +
  "without a decision from the person, end with one line: NEEDS_YOU: <question>";

/** Finds the question that `WORK_RULES` asks for. */
export const QUESTION = /^[^\w\n]*NEEDS_YOU:\s*(.+)$/m;

/** What Claude said without the words that are only meant for the console. */
export const toReadable = (text: string) => text.replaceAll(VERDICT, "").replace(QUESTION, "$1").trim();

export const REVIEW_RULES =
  "Review the uncommitted changes in this repository (git status, git diff, and new files) against the task " +
  "below, CLAUDE.md and the rules it names, and the security-check skill if there is one. Look for wrong " +
  "behaviour, missing authorization or validation, missing tests, and UI that breaks those rules or is hard to " +
  "use. Do not change files and do not run the test suites; a later stage does. List only problems that must be " +
  "fixed, with file and line. End with exactly one line: VERDICT: PASS or VERDICT: FAIL.";

/** Finds the verdicts that `REVIEW_RULES` asks for; the last one counts. */
export const VERDICT = /^[^\w\n]*VERDICT:[^\w\n]*(PASS|FAIL)[^\w\n]*$/gm;
