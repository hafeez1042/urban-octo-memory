import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { IChat, IChatMessage, IChatSummary } from "../shared/types.ts";
import { askClaude, describeTool, type IContentBlock } from "./claude.ts";
import { UserError } from "./errors.ts";
import { announce } from "./live.ts";
import { ROOT, WORKTREES_DIR } from "./paths.ts";

const CONFIG_DIR = process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), ".claude");
const TITLE_LENGTH = 80;

interface ITranscriptLine {
  type: string;
  aiTitle?: string;
  cwd?: string;
  isMeta?: boolean;
  isSidechain?: boolean;
  message?: { content?: string | IContentBlock[] };
}

const running = new Map<string, AbortController>();
const errors = new Map<string, string>();
/** Messages sent from here, shown until Claude writes them to its transcript. */
const pending = new Map<string, string>();

/** Claude Code stores each project's chats under its path with punctuation replaced. */
const toFolderName = (directory: string) => directory.replaceAll(/[^a-zA-Z0-9]/g, "-");

const findTranscripts = () => {
  const base = path.join(CONFIG_DIR, "projects");
  if (!fs.existsSync(base)) return [];
  const worktrees = toFolderName(WORKTREES_DIR + path.sep);
  return fs
    .readdirSync(base)
    .filter((name) => name === toFolderName(ROOT) || name.startsWith(worktrees))
    .flatMap((name) =>
      fs
        .readdirSync(path.join(base, name))
        .filter((entry) => entry.endsWith(".jsonl"))
        .map((entry) => ({ id: path.basename(entry, ".jsonl"), file: path.join(base, name, entry) })),
    );
};

const parseLine = (line: string): ITranscriptLine[] => {
  try {
    return [JSON.parse(line) as ITranscriptLine];
  } catch {
    // The last line may still be being written.
    return [];
  }
};

const readLines = (file: string) => fs.readFileSync(file, "utf8").split("\n").flatMap(parseLine);

/** Drops the notes Claude Code adds around what the person typed. */
const cleanUserText = (text: string) =>
  text.replaceAll(/<(system-reminder|local-command-[a-z]+|command-[a-z]+)>[\s\S]*?<\/\1>/g, "").trim();

const toMessage = (line: ITranscriptLine): IChatMessage | null => {
  if (line.isMeta || line.isSidechain || (line.type !== "user" && line.type !== "assistant")) return null;
  const { content = [] } = line.message ?? {};
  const blocks = typeof content === "string" ? [{ type: "text", text: content }] : content;
  const joined = blocks.filter((block) => block.type === "text").map((block) => block.text ?? "").join("\n\n");
  const text = line.type === "user" ? cleanUserText(joined) : joined.trim();
  const tools = blocks.filter((block) => block.type === "tool_use").map(describeTool);
  return text || tools.length > 0 ? { role: line.type, text, tools } : null;
};

/** Joins the pieces of one answer, which the transcript stores line by line. */
const mergeAnswers = (messages: IChatMessage[]) =>
  messages.reduce<IChatMessage[]>((merged, message) => {
    const last = merged.at(-1);
    if (last?.role !== "assistant" || message.role !== "assistant" || (last.text && message.text)) {
      return [...merged, message];
    }
    const joined = { ...last, text: last.text || message.text, tools: [...last.tools, ...message.tools] };
    return [...merged.slice(0, -1), joined];
  }, []);

const titleOf = (lines: ITranscriptLine[]) => {
  const aiTitle = lines.findLast((line) => line.aiTitle)?.aiTitle;
  const firstMessage = lines.map(toMessage).find((message) => message?.role === "user" && message.text);
  const [firstLine = ""] = (firstMessage?.text ?? "").split("\n");
  return (aiTitle ?? (firstLine || "Untitled chat")).slice(0, TITLE_LENGTH);
};

const summaries = new Map<string, { modified: number; title: string }>();

/** Transcripts can be large, so a title is read again only after the file changes. */
const summarize = ({ id, file }: { id: string; file: string }): IChatSummary => {
  const modified = fs.statSync(file).mtimeMs;
  let summary = summaries.get(file);
  if (summary?.modified !== modified) {
    summary = { modified, title: titleOf(readLines(file)) };
    summaries.set(file, summary);
  }
  return { id, title: summary.title, updatedAt: new Date(modified).toISOString(), isRunning: running.has(id) };
};

export const listChats = (): IChatSummary[] => {
  const stored = findTranscripts().map(summarize);
  const known = new Set(stored.map((chat) => chat.id));
  const starting = [...pending]
    .filter(([id]) => !known.has(id))
    .map(([id, text]) => ({
      id,
      title: text.slice(0, TITLE_LENGTH),
      updatedAt: new Date().toISOString(),
      isRunning: running.has(id),
    }));
  return [...starting, ...stored].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

export const readChat = (id: string): IChat => {
  const transcript = findTranscripts().find((entry) => entry.id === id);
  const sent = pending.get(id);
  if (!transcript && !sent) throw new UserError("Chat not found", 404);

  const messages = transcript
    ? mergeAnswers(readLines(transcript.file).map(toMessage).filter((message) => message !== null))
    : [];
  const isWritten = messages.findLast((message) => message.role === "user")?.text === sent;
  if (sent && !isWritten) messages.push({ role: "user", text: sent, tools: [] });
  const summary = transcript
    ? summarize(transcript)
    : { id, title: sent ?? "", updatedAt: new Date().toISOString(), isRunning: running.has(id) };
  return { ...summary, messages, error: errors.get(id) };
};

export const sendMessage = (id: string, text: string) => {
  if (running.has(id)) throw new UserError("Claude is still answering.", 409);
  const transcript = findTranscripts().find((entry) => entry.id === id);
  // A task's chat continues in that task's folder, if it still exists.
  const recorded = transcript && readLines(transcript.file).find((line) => line.cwd)?.cwd;
  if (recorded && !fs.existsSync(recorded)) throw new UserError("The folder of this chat was removed.", 410);

  const controller = new AbortController();
  running.set(id, controller);
  pending.set(id, text);
  errors.delete(id);
  askClaude({
    prompt: text,
    cwd: recorded ?? ROOT,
    sessionId: id,
    resume: transcript !== undefined,
    signal: controller.signal,
    onBlock: () => announce("chats"),
  })
    .then(() => pending.delete(id))
    .catch((error: Error) => {
      if (!controller.signal.aborted) errors.set(id, error.message);
    })
    .finally(() => {
      running.delete(id);
      announce("chats");
    });
  announce("chats");
};

export const stopChat = (id: string) => running.get(id)?.abort(new Error("Stopped"));
