import fs from "node:fs";
import path from "node:path";
import type { ILogEntry, IPlanTask, IStage, IStageRun, ITask } from "../../shared/types.ts";

const START = Date.UTC(2026, 0, 5, 9, 0);
const MINUTE_MS = 60_000;
const at = (minute: number) => new Date(START + minute * MINUTE_MS).toISOString();

const LONG = "Averyveryverylongtitlewithoutanyspaces".repeat(5);

/** `build:passed review:failed`: one stage after the other, five minutes each. */
const runsOf = (text: string) =>
  text.split(" ").map((part, index): IStageRun => {
    const [stage, status] = part.split(":") as [IStage, IStageRun["status"]];
    return { stage, status, startedAt: at(index * 5), finishedAt: at(index * 5 + 5) };
  });

const taskOf = (number: number, title: string, change: Partial<ITask>): ITask => ({
  id: `C-00${number}`,
  title,
  prompt: "",
  status: "done",
  runs: runsOf("build:passed review:passed test:passed"),
  followUps: [],
  branch: `task/c-00${number}`,
  worktree: `/nowhere/C-00${number}`,
  createdAt: at(0),
  ...change,
});

export const SEEDED_TASKS = {
  failed: taskOf(1, "Send an email when an order ships", {
    status: "needs_you",
    runs: runsOf("build:passed review:passed test:failed fix:passed review:passed test:failed"),
    blocker: { message: "The tests still fail after 3 fixes.", isQuestion: false },
  }),
  question: taskOf(2, LONG, {
    status: "needs_you",
    runs: runsOf("build:stopped"),
    blocker: { message: `Every order, or only ${LONG}?`, isQuestion: true },
  }),
  waiting: taskOf(3, "Filter orders", {
    status: "queued",
    prompt: `By status and ${LONG}`,
    runs: [],
    waitUntil: new Date(Date.now() + 60 * MINUTE_MS).toISOString(),
  }),
  stopped: taskOf(4, "Remove the import", { status: "stopped", runs: runsOf("build:stopped") }),
  done: taskOf(5, "Add orders", {}),
  changed: taskOf(6, "Add an export", { pullRequestUrl: "https://dev.azure.com/x", hasUnsentWork: true }),
};

const LOG: [number, ILogEntry["kind"], string][] = [
  [0, "you", `Use the mail settings.\n\n- One email per order\n- ${LONG}`],
  [0, "text", `I'll read the rules first.\n\n| File | Why |\n| --- | --- |\n| \`${LONG}\` | It sends |`],
  [0, "step", `Read: ${LONG}`],
  [0, "step", "Edit: src/mail.ts"],
  [5, "command", "pnpm test"],
  [5, "output", `FAIL ${LONG}\nexpected 2 to be 1`],
];

const PLAN: IPlanTask[] = [
  { id: "T1", title: "Sign in", status: "done" },
  { id: "T2", title: LONG, status: "blocked", blockedReason: `Which tenant? ${LONG}` },
  { id: "T3", title: "Orders", status: "in_progress" },
  { id: "T4", title: "Reports", status: "todo" },
];

export const SEEDED_CHAT = "7f1c9a52-3b0e-4c55-9d2e-6a1f0c8b7e11";
const CHAT: ["user" | "assistant", string][] = [
  ["user", `Why is ${LONG} slow?`],
  [
    "assistant",
    `# Answer\n\nAn **index** is missing:\n\n\`\`\`sql\nCREATE INDEX ${LONG};\n\`\`\`\n\n1. Add it\n2. Test it`,
  ],
];

const write = (file: string, content: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};
const toLines = (values: unknown[]) => values.map((value) => `${JSON.stringify(value)}\n`).join("");

/** A project in which every screen has something on it, including text that is far too long. */
export const seed = ({ root, claude }: { root: string; claude: string }) => {
  const pm = path.join(root, ".pm");
  write(path.join(pm, "console/tasks.json"), JSON.stringify(Object.values(SEEDED_TASKS)));
  const log = LOG.map(([run, kind, text]): ILogEntry => ({ at: at(run), run, kind, text }));
  write(path.join(pm, "console/logs/C-001.jsonl"), toLines(log));
  write(path.join(pm, "tasks.json"), JSON.stringify({ tasks: PLAN }));
  write(path.join(pm, "BLOCKED.md"), "# Decide\n\nWhich tenant?");
  write(
    path.join(root, ".mcp.json"),
    JSON.stringify({ mcpServers: { files: { command: "npx", args: ["-y", LONG] } } }),
  );

  const folder = path.join(claude, "projects", root.replaceAll(/[^a-zA-Z0-9]/g, "-"));
  const lines = CHAT.map(([type, text]) => ({
    type,
    cwd: root,
    message: { content: [{ type: "text", text }] },
  }));
  write(path.join(folder, `${SEEDED_CHAT}.jsonl`), toLines(lines));
};
