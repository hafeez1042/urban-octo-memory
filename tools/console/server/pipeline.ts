import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { IStage } from "../shared/types.ts";
import { askClaude, describeTool, type IContentBlock } from "./claude.ts";
import { UserError } from "./errors.ts";
import { commitAll, createWorktree } from "./git.ts";
import { run } from "./process.ts";
import { getSettings } from "./settings.ts";
import { appendLog, getTask, updateTask } from "./tasks.ts";

const MAX_FIXES = 3;
const FINDINGS_LENGTH = 6000;
/** Each task tests its own web server, so parallel tasks need different ports. */
const E2E_BASE_PORT = 4500;

const BUILD_RULES =
  "Follow CLAUDE.md and rules/. Include the tests the change needs. Do not commit, push or switch branch: " +
  "the console does that. If you cannot continue without a decision from the person, end with one line: " +
  "NEEDS_YOU: <question>";

const REVIEW_PROMPT =
  "Review the uncommitted changes in this repository (git status, git diff, and new files) against the task " +
  "below, CLAUDE.md, and the security-check skill. Look for wrong behaviour, missing authorization or validation, " +
  "missing tests, and UI that breaks rules/frontend/ui-ux.md. Do not change files and do not run the test " +
  "suites; a later stage does. List only problems that must be fixed, with file and line. End with exactly " +
  "one line: VERDICT: PASS or VERDICT: FAIL.";

/** Passing returns `null`; anything else is what has to be fixed. */
type IFindings = string | null;

/** One task, from an empty worktree to a commit on its own branch. */
export class Pipeline {
  private readonly id: string;
  private readonly signal: AbortSignal;

  constructor(id: string, signal: AbortSignal) {
    this.id = id;
    this.signal = signal;
  }

  execute = async () => {
    const { runs, guidance, title } = getTask(this.id);
    await this.prepare();
    let findings = runs.some((item) => item.stage === "build" && item.status === "passed")
      ? await this.resumeWith(guidance)
      : await this.build(guidance);

    for (let fixes = 0; findings !== null; fixes += 1) {
      if (fixes === MAX_FIXES) throw new UserError(`Still failing after ${MAX_FIXES} fixes:\n${findings}`);
      await this.fix(findings);
      findings = await this.verify();
    }
    const hasChanges = await commitAll(getTask(this.id).worktree, `feat(${this.id}): ${title}`);
    if (!hasChanges) this.log("setup", "output", "No files were changed.");
  };

  private prepare = async () => {
    const { branch } = getTask(this.id);
    const worktree = await createWorktree(this.id, branch);
    const needsInstall =
      fs.existsSync(path.join(worktree, "pnpm-lock.yaml")) && !fs.existsSync(path.join(worktree, "node_modules"));
    if (!needsInstall) return;
    this.log("setup", "output", "Installing dependencies…");
    const command = "pnpm install --frozen-lockfile --prefer-offline";
    const { code, output } = await run(command, [], { cwd: worktree, shell: true, signal: this.signal });
    if (code !== 0) throw new UserError(`Installing dependencies failed:\n${output.slice(-FINDINGS_LENGTH)}`);
  };

  private build = async (guidance?: string) => {
    const { prompt, title, runs } = getTask(this.id);
    const isRetry = runs.length > 0;
    await this.stage("build", async () => {
      const task = [title, prompt, guidance && `The person adds: ${guidance}`].filter(Boolean).join("\n\n");
      // A fresh id: an interrupted first session may exist and cannot be created twice.
      if (isRetry) updateTask(this.id, { sessionId: randomUUID() });
      await this.askBuilder("build", `${task}\n\n${BUILD_RULES}`, false);
      return null;
    });
    return this.verify();
  };

  private resumeWith = async (guidance?: string): Promise<IFindings> => guidance ?? this.verify();

  private verify = async (): Promise<IFindings> => (await this.review()) ?? (await this.test());

  private review = () =>
    this.stage("review", async () => {
      const { title, prompt, worktree } = getTask(this.id);
      const answer = await askClaude({
        prompt: `Review: ${title}\n\n${REVIEW_PROMPT}\n\nTask: ${title}\n${prompt}`,
        cwd: worktree,
        sessionId: randomUUID(),
        resume: false,
        readOnly: true,
        signal: this.signal,
        onBlock: this.logBlock("review"),
      });
      return /^\W*VERDICT:\W*PASS\W*$/m.test(answer) ? null : answer;
    });

  private test = () =>
    this.stage("test", async () => {
      const { worktree } = getTask(this.id);
      for (const command of getSettings().checks) {
        this.log("test", "tool", command);
        const { code, output } = await run(command, [], {
          cwd: worktree,
          shell: true,
          signal: this.signal,
          env: { ...this.env(), CI: "1" },
        });
        if (code !== 0) {
          const failure = output.slice(-FINDINGS_LENGTH);
          this.log("test", "output", failure);
          return `\`${command}\` failed:\n${failure}`;
        }
      }
      return null;
    });

  private fix = (findings: string) =>
    this.stage("fix", async () => {
      updateTask(this.id, { guidance: undefined });
      await this.askBuilder("fix", `Fix this, at its cause:\n\n${findings}\n\n${BUILD_RULES}`, true);
      return null;
    });

  private askBuilder = async (stage: IStage, prompt: string, resume: boolean) => {
    const { sessionId, worktree: cwd } = getTask(this.id);
    const { signal } = this;
    const onBlock = this.logBlock(stage);
    const answer = await askClaude({ prompt, cwd, sessionId, resume, signal, onBlock, env: this.env() });
    const question = /^\W*NEEDS_YOU:\s*(.+)$/m.exec(answer)?.[1];
    if (question) throw new UserError(question);
  };

  private env = () => ({ TURBO_UI: "false", E2E_PORT: String(E2E_BASE_PORT + Number(this.id.slice(2))) });

  private stage = async (stage: IStage, work: () => Promise<IFindings>): Promise<IFindings> => {
    this.signal.throwIfAborted();
    const startedAt = new Date().toISOString();
    updateTask(this.id, { runs: [...getTask(this.id).runs, { stage, status: "running", startedAt }] });
    try {
      const findings = await work();
      this.finishStage(findings === null);
      return findings;
    } catch (error) {
      this.finishStage(false);
      throw error;
    }
  };

  private finishStage = (passed: boolean) => {
    const runs = [...getTask(this.id).runs];
    const last = runs.pop();
    if (!last) return;
    const finishedAt = new Date().toISOString();
    updateTask(this.id, { runs: [...runs, { ...last, status: passed ? "passed" : "failed", finishedAt }] });
  };

  private log = (stage: IStage | "setup", kind: "text" | "tool" | "output", text: string) =>
    appendLog(this.id, { stage, kind, text });

  private logBlock = (stage: IStage) => (block: IContentBlock) => {
    if (block.type === "text" && block.text?.trim()) this.log(stage, "text", block.text.trim());
    if (block.type === "tool_use") this.log(stage, "tool", describeTool(block));
  };
}
