import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { IRunStatus, IStage, ITask } from "../shared/types.ts";
import { askClaude, describeStep, type IContentBlock } from "./claude.ts";
import { Question, UsageLimit, UserError } from "./errors.ts";
import { commitAll, createWorktree } from "./git.ts";
import { run } from "./process.ts";
import { QUESTION, REVIEW_RULES, toReadable, VERDICT, WORK_RULES } from "./prompts.ts";
import { getSettings } from "./settings.ts";
import { appendLog, getTask, readLog, updateTask } from "./tasks.ts";
import { isRemembered } from "./transcripts.ts";

const MAX_FIXES = 3;
const OUTPUT_LENGTH = 6000;
/** Each task tests its own web server, so parallel tasks need different ports. */
const E2E_BASE_PORT = 4500;
const COMMAND_MINUTES = 60;
const CLAUDE_MINUTES = 180;

const paragraphs = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join("\n\n");

const describeTask = ({ title, prompt, followUps }: ITask) =>
  paragraphs(title, prompt, followUps.length > 0 && `The person added later:\n${followUps.join("\n")}`);

/** One task, from an empty folder to a commit on its own branch. */
export class Pipeline {
  private readonly id: string;
  private readonly signal: AbortSignal;

  constructor(id: string, signal: AbortSignal) {
    this.id = id;
    this.signal = signal;
  }

  execute = async () => {
    const { runs, todo } = this.task();
    const isBuilt = runs.some((item) => item.stage === "build" && item.status === "passed");
    if (!isBuilt) await this.build();
    else if (todo) await this.fix();

    for (let fixes = 0; !(await this.verify()); fixes += 1) {
      if (fixes === MAX_FIXES) {
        const isReview = this.task().runs.at(-1)?.stage === "review";
        throw new UserError(
          `${isReview ? "The review still finds problems" : "The tests still fail"} after ${MAX_FIXES} fixes.`,
        );
      }
      await this.fix();
    }
    const { worktree, title } = this.task();
    await commitAll(worktree, `feat(${this.id}): ${title}`);
  };

  private task = () => getTask(this.id);

  private build = () =>
    this.stage("build", async () => {
      const { title, prompt, todo, sessionId } = this.task();
      const isStarted = isRemembered(sessionId);
      const said = isStarted ? todo : paragraphs(prompt || title, todo);
      this.quote(said);
      await this.askBuilder(isStarted ? paragraphs(todo, "Continue the task.") : "Do this task.");
    });

  private fix = () =>
    this.stage("fix", async () => {
      const { todo, findings } = this.task();
      this.quote(todo);
      await this.askBuilder(paragraphs(todo, findings && `Fix this, at its cause:\n\n${findings}`));
    });

  /** Both have to pass. What they find is kept on the task, for the next fix. */
  private verify = async () => {
    const findings = (await this.review()) ?? (await this.test());
    updateTask(this.id, { findings: findings ?? undefined });
    return findings === null;
  };

  private review = () =>
    this.stage("review", async () => {
      const task = this.task();
      const answer = await askClaude({
        prompt: `${REVIEW_RULES}\n\nTask: ${describeTask(task)}`,
        cwd: task.worktree,
        readOnly: true,
        signal: this.signal,
        minutes: CLAUDE_MINUTES,
        onBlock: this.logBlock,
      });
      const isPassed = [...answer.matchAll(VERDICT)].at(-1)?.[1] === "PASS";
      return isPassed ? null : toReadable(answer) || "The reviewer gave no reason.";
    });

  private test = () =>
    this.stage("test", async () => {
      for (const command of getSettings().checks) {
        this.log("command", command);
        const { code, output } = await this.runCommand(command, { CI: "1" });
        if (code !== 0) {
          this.log("output", output);
          return `\`${command}\` failed:\n${output}`;
        }
      }
      return null;
    });

  private askBuilder = async (request: string) => {
    const { sessionId } = this.task();
    // Claude forgets a conversation after some weeks, and then needs the whole task again. An id is
    // never tried twice: Claude refuses to start a conversation under one it has seen.
    const isNew = !isRemembered(sessionId);
    const session = { id: isNew ? randomUUID() : sessionId, isNew };
    updateTask(this.id, { sessionId: session.id });
    const task = this.task();
    const answer = await askClaude({
      prompt: paragraphs(isNew && describeTask(task), request, WORK_RULES),
      cwd: task.worktree,
      session,
      signal: this.signal,
      minutes: CLAUDE_MINUTES,
      onBlock: this.logBlock,
      env: this.env(),
    });
    updateTask(this.id, { todo: undefined });
    const question = QUESTION.exec(answer)?.[1];
    if (question) throw new Question(question.trim());
  };

  private runCommand = async (command: string, env?: Record<string, string>) => {
    const { code, output } = await run(command, [], {
      cwd: this.task().worktree,
      shell: true,
      signal: this.signal,
      minutes: COMMAND_MINUTES,
      env: { ...this.env(), ...env },
    });
    return { code, output: output.trim().slice(-OUTPUT_LENGTH) };
  };

  private env = () => ({ TURBO_UI: "false", E2E_PORT: String(E2E_BASE_PORT + Number(this.id.slice(2))) });

  /** The folder and its dependencies. Normally there already, except the first time. */
  private prepare = async () => {
    const { worktree, branch } = this.task();
    await createWorktree(worktree, branch);
    const has = (name: string) => fs.existsSync(path.join(worktree, name));
    if (!has("pnpm-lock.yaml") || has("node_modules")) return;
    const command = "pnpm install --frozen-lockfile --prefer-offline";
    this.log("command", command);
    const { code, output } = await this.runCommand(command);
    if (code === 0) return;
    this.log("output", output);
    throw new UserError("Installing the dependencies failed.");
  };

  /** Runs one stage and records how it went. `work` returns what has to be fixed, if anything. */
  private stage = async (stage: IStage, work: () => Promise<string | null | void>): Promise<string | null> => {
    this.signal.throwIfAborted();
    const startedAt = new Date().toISOString();
    updateTask(this.id, { runs: [...this.task().runs, { stage, status: "running", startedAt }] });
    try {
      await this.prepare();
      const findings = (await work()) ?? null;
      this.finishStage(findings === null ? "passed" : "failed");
      return findings;
    } catch (error) {
      if (error instanceof UsageLimit) updateTask(this.id, { runs: this.task().runs.slice(0, -1) });
      else this.finishStage(this.signal.aborted || error instanceof Question ? "stopped" : "failed");
      throw error;
    }
  };

  private finishStage = (status: IRunStatus) => {
    const finishedAt = new Date().toISOString();
    const runs = this.task().runs.map((item, index, all) =>
      index === all.length - 1 ? { ...item, status, finishedAt } : item,
    );
    updateTask(this.id, { runs });
  };

  private log = (kind: Parameters<typeof appendLog>[1], text: string) => appendLog(this.id, kind, text);

  /** What the person said. Once, also when the usage limit makes a stage start over. */
  private quote = (text?: string) => {
    const run = this.task().runs.length - 1;
    const isKnown = readLog(this.id).some((entry) => entry.run === run && entry.text === text);
    if (text && !isKnown) this.log("you", text);
  };

  private logBlock = (block: IContentBlock) => {
    const text = block.type === "text" && toReadable(block.text ?? "");
    if (text) this.log("text", text);
    if (block.type === "tool_use") this.log("step", describeStep(block, this.task().worktree));
  };
}
