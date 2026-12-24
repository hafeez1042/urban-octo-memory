import fs from "node:fs";
import type { IChat, IChatMessage, IChatSummary } from "../shared/types.ts";
import { askClaude } from "./claude.ts";
import { UserError } from "./errors.ts";
import { announce } from "./live.ts";
import { isInProject, ROOT } from "./paths.ts";
import { findCandidates, readEnds, readLatest, toMessages, type ITranscriptLine } from "./transcripts.ts";

const TITLE_LENGTH = 80;
const VISIBLE_MESSAGES = 200;

const running = new Map<string, AbortController>();
const errors = new Map<string, string>();
/** Messages sent from here, shown until Claude writes them to its transcript. */
const pending = new Map<string, string>();

const titleOf = (lines: ITranscriptLine[], messages: IChatMessage[]) => {
  const given = lines.findLast((line) => line.customTitle)?.customTitle;
  const found = lines.findLast((line) => line.aiTitle)?.aiTitle;
  const [question] = (messages.find((message) => message.role === "user")?.text ?? "").split("\n");
  return (given || found || question || "Untitled chat").slice(0, TITLE_LENGTH);
};

interface IStoredChat {
  id: string;
  file: string;
  modified: number;
  title: string;
  /** Where it was started, which is also where it goes on. */
  cwd: string;
  /** Claude Code also keeps a file for a session in which nothing was said. */
  isEmpty: boolean;
}

const known = new Map<string, IStoredChat>();

/** Read again only after it changed. */
const inspect = ({ id, file }: { id: string; file: string }): IStoredChat => {
  const modified = fs.statSync(file).mtimeMs;
  const before = known.get(file);
  if (before?.modified === modified) return before;
  const lines = readEnds(file);
  const messages = toMessages(lines);
  const chat = {
    id,
    file,
    modified,
    title: titleOf(lines, messages),
    cwd: lines.find((line) => line.cwd)?.cwd ?? ROOT,
    isEmpty: messages.length === 0,
  };
  known.set(file, chat);
  return chat;
};

/** Chats held in the project itself. What tasks said to Claude is on the task's own page. */
const listStored = () =>
  findCandidates()
    .map(inspect)
    .filter((chat) => !chat.isEmpty && isInProject(chat.cwd));

const findStored = (id: string) => listStored().find((chat) => chat.id === id);

const summarize = ({
  id,
  title,
  modified,
}: Pick<IStoredChat, "id" | "title" | "modified">): IChatSummary => ({
  id,
  title,
  updatedAt: new Date(modified).toISOString(),
  isRunning: running.has(id),
});

const summarizePending = (id: string, text: string) =>
  summarize({ id, title: text.slice(0, TITLE_LENGTH), modified: Date.now() });

export const listChats = (): IChatSummary[] => {
  const stored = listStored();
  const ids = new Set(stored.map((chat) => chat.id));
  const starting = [...pending]
    .filter(([id]) => !ids.has(id))
    .map(([id, text]) => summarizePending(id, text));
  return [...starting, ...stored.map(summarize)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

export const readChat = (id: string): IChat => {
  const stored = findStored(id);
  const sent = pending.get(id);
  if (!stored && !sent) throw new UserError("Chat not found", 404);

  const { messages, isCut } = stored ? readLatest(stored.file) : { messages: [], isCut: false };
  const isWritten = messages.findLast((message) => message.role === "user")?.text === sent;
  if (sent && !isWritten) messages.push({ role: "user", text: sent, steps: [] });
  return {
    ...(stored ? summarize(stored) : summarizePending(id, sent ?? "")),
    messages: messages.slice(-VISIBLE_MESSAGES),
    hasEarlier: isCut || messages.length > VISIBLE_MESSAGES,
    error: errors.get(id),
  };
};

export const sendMessage = (id: string, text: string) => {
  if (running.has(id)) throw new UserError("Claude is still answering.", 409);
  const stored = findStored(id);
  if (stored && !fs.existsSync(stored.cwd)) throw new UserError("The folder of this chat was removed.", 410);

  const controller = new AbortController();
  running.set(id, controller);
  pending.set(id, text);
  errors.delete(id);
  askClaude({
    prompt: text,
    cwd: stored?.cwd ?? ROOT,
    role: "chat",
    session: { id, isNew: stored === undefined },
    signal: controller.signal,
    minutes: null,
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
