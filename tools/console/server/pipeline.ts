import { randomUUID } from "node:crypto";
import type { IRunStatus, IStage, ITask } from "../shared/types.ts";
import { askClaude, describeStep, type IContentBlock } from "./claude.ts";
import { Question, UsageLimit, UserError } from "./errors.ts";
import { commitAll, createWorktree, toCommitMessage } from "./git.ts";
import { createLine } from "./line.ts";
import { reservePorts } from "./ports.ts";
import { run } from "./process.ts";
import { packageManagerOf } from "./project.ts";
import { QUESTION, REVIEW_RULES, toReadable, VERDICT, WORK_RULES } from "./prompts.ts";
import { getChecks } from "./settings.ts";
import { appendLog, getTask, readLog, updateTask } from "./tasks.ts";
import { isRemembered } from "./transcripts.ts";

const MAX_FIXES = 3;
const OUTPUT_LENGTH = 6000;
const COMMAND_MINUTES = 60;
const CLAUDE_MINUTES = 180;

/** Two tasks would fail each other's tests: many projects start a server on a port of their own. */
const inTestTurn = createLine();

const paragraphs = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join("\n\n");

/** Text of the person never comes first in a prompt: Claude takes one that starts with a slash for a command. */
const describeTask = ({ title, prompt, followUps }: ITask) =>
  paragraphs(
    `Task: ${title}`,
    prompt,
    followUps.length > 0 && `The person added later:\n${followUps.join("\n")}`,
  );
const quoteNew = ({ todo }: ITask) => todo && `The person says:\n${todo}`;

/** One task, from an empty folder to a commit on its own branch. */
export class Pipeline {
  private readonly id: string;
  private readonly signal: AbortSignal;
  private port = 0;

  constructor(id: string, signal: AbortSignal) {
    this.id = id;
    this.signal = signal;
  }

  execute = async () => {
    const { first, release } = await reservePorts();
    this.port = first;
    try {
      await this.work();
    } finally {
      await release();
    }
  };

  private work = async () => {
    const { runs, todo } = this.task();
    const isBuilt = runs.some((item) => item.stage === "build" && item.status === "passed");
    if (!isBuilt) await this.build();
    else if (todo) await this.fix();

    for (let fixes = 0; ; fixes += 1) {
      const problem = await this.verify();
      if (!problem) return;
      if (fixes === MAX_FIXES) throw new UserError(`${problem} after ${MAX_FIXES} fixes.`);
      await this.fix();
    }
  };

  private task = () => getTask(this.id);

  private build = () =>
    this.stage("build", async () => {
      const task = this.task();
      const isStarted = isRemembered(task.sessionId);
      this.quote(isStarted ? task.todo : paragraphs(task.prompt || task.title, task.todo));
      await this.askBuilder(isStarted ? paragraphs(quoteNew(task), "Continue the task.") : "Do this task.");
    });

  private fix = () =>
    this.stage("fix", async () => {
      const task = this.task();
      this.quote(task.todo);
      await this.askBuilder(
        paragraphs(quoteNew(task), task.findings && `Fix this, at its cause:\n\n${task.findings}`),
      );
    });

  /** Returns what is wrong, if anything. What exactly was found is kept on the task, for the next fix. */
  private verify = async () => {
    const remarks = await this.review();
    const findings = remarks ?? (await this.test());
    updateTask(this.id, { findings: findings ?? undefined });
    if (remarks !== null) return "The review still finds problems";
    return findings === null ? null : "The tests still fail";
  };

  private review = () =>
    this.stage("review", async () => {
      const task = this.task();
      const answer = await askClaude({
        prompt: paragraphs(REVIEW_RULES, describeTask(task)),
        cwd: task.worktree,
        role: "reviewer",
        signal: this.signal,
        minutes: CLAUDE_MINUTES,
        onBlock: this.logBlock,
      });
      const isPassed = [...answer.matchAll(VERDICT)].at(-1)?.[1] === "PASS";
      return isPassed ? null : toReadable(answer) || "The reviewer gave no reason.";
    });

  /** The commit belongs to it, because the hooks of a project are tests as well. */
  private test = () => {
    const checks = getChecks(this.task().worktree);
    const work = () =>
      inTestTurn(async () => (await this.runChecks(checks)) ?? (await this.commit()), {
        signal: this.signal,
        onWait: () => this.log("step", "Waiting for the tests of another task"),
      });
    return checks.length > 0 ? this.stage("test", work) : work();
  };

  private runChecks = async (checks: string[]) => {
    for (const command of checks) {
      this.log("command", command);
      const { code, output } = await this.runCommand(command, { CI: "1" });
      if (code !== 0) return this.refuse(command, output);
    }
    return null;
  };

  private commit = async () => {
    const { worktree, title, pullRequestUrl } = this.task();
    const message = toCommitMessage(this.id, title);
    const { isMade, refusal } = await commitAll(worktree, message, this.signal);
    if (isMade && pullRequestUrl) updateTask(this.id, { hasUnsentWork: true });
    if (refusal === undefined) return null;
    const command = `git commit -m "${message}"`;
    this.log("command", command);
    return this.refuse(command, refusal.slice(-OUTPUT_LENGTH));
  };

  /** Shown to the person, and returned for Claude. */
  private refuse = (command: string, output: string) => {
    this.log("output", output);
    return `\`${command}\` failed:\n${output}`;
  };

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
      role: "builder",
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

  private env = () => ({ TURBO_UI: "false", E2E_PORT: String(this.port) });

  /** The folder and its packages. Normally there already, except the first time. */
  private prepare = async () => {
    const { worktree, branch, base } = this.task();
    // Remembered here, because a folder with packages may be left by an installation that was cut short.
    if (await createWorktree({ folder: worktree, branch, base, signal: this.signal }))
      updateTask(this.id, { isInstalled: false });
    const { install } = packageManagerOf(worktree) ?? {};
    if (!install || this.task().isInstalled) return;
    this.log("command", install);
    const { code, output } = await this.runCommand(install);
    updateTask(this.id, { isInstalled: code === 0 });
    if (code === 0) return;
    this.log("output", output);
    throw new UserError("Installing the packages failed.");
  };

  /** Runs one stage and records how it went. `work` returns what has to be fixed, if anything. */
  private stage = async (
    stage: IStage,
    work: () => Promise<string | null | void>,
  ): Promise<string | null> => {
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
