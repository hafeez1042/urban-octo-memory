import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { IChatMessage } from "../shared/types.ts";
import { describeStep, type IContentBlock } from "./claude.ts";
import { ROOT, toComparable } from "./paths.ts";
import { readJsonLinesBetween } from "./store.ts";

const KILOBYTE = 1024;
/** Enough for the first question, and for the title, which Claude Code repeats now and then. */
const EDGE = 64 * KILOBYTE;
/** Enough for more messages than are shown. */
const LATEST = 4 * KILOBYTE * KILOBYTE;

/** Where Claude Code keeps every conversation, one folder per directory it was started in. */
const PROJECTS_DIR = path.join(
  process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), ".claude"),
  "projects",
);

export interface ITranscriptLine {
  type: string;
  aiTitle?: string;
  /** Given by the person. */
  customTitle?: string;
  cwd?: string;
  isMeta?: boolean;
  isSidechain?: boolean;
  message?: { content?: string | IContentBlock[] };
}

const listFolders = () => (fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR) : []);

const isSaid = ({ type }: ITranscriptLine) => type === "user" || type === "assistant";

/** Whether Claude still remembers this conversation, so that it can go on. */
export const isRemembered = (id: string | undefined): id is string =>
  listFolders()
    .map((name) => path.join(PROJECTS_DIR, name, `${id}.jsonl`))
    .some((file) => fs.existsSync(file) && readEnds(file).some(isSaid));

const PROJECT_PREFIX = toComparable(ROOT.replaceAll(/[^a-zA-Z0-9]/g, "-"));

/** The folder's name is its path with punctuation replaced, so this also finds neighbours of the project. */
export const findCandidates = () =>
  listFolders()
    .filter((name) => toComparable(name).startsWith(PROJECT_PREFIX))
    .flatMap((name) =>
      fs
        .readdirSync(path.join(PROJECTS_DIR, name))
        .filter((entry) => entry.endsWith(".jsonl"))
        .map((entry) => ({ id: path.basename(entry, ".jsonl"), file: path.join(PROJECTS_DIR, name, entry) })),
    );

/** Drops the notes Claude Code adds around what the person typed. */
const cleanUserText = (text: string) =>
  text.replaceAll(/<(system-reminder|local-command-[a-z]+|command-[a-z]+)>[\s\S]*?<\/\1>/g, "").trim();

const toMessage = (line: ITranscriptLine): IChatMessage | null => {
  if (line.isMeta || line.isSidechain || (line.type !== "user" && line.type !== "assistant")) return null;
  const { content = [] } = line.message ?? {};
  const blocks = typeof content === "string" ? [{ type: "text", text: content }] : content;
  const joined = blocks
    .filter((block) => block.type === "text")
    .map((block) => block.text ?? "")
    .join("\n\n");
  const text = line.type === "user" ? cleanUserText(joined) : joined.trim();
  const steps = blocks
    .filter((block) => block.type === "tool_use")
    .map((block) => describeStep(block, line.cwd ?? ROOT));
  return text || steps.length > 0 ? { role: line.type, text, steps } : null;
};

/** Joins the pieces of one answer, which the transcript stores line by line. */
export const toMessages = (lines: ITranscriptLine[]) => {
  const messages: IChatMessage[] = [];
  for (const line of lines) {
    const message = toMessage(line);
    const last = messages.at(-1);
    if (!message) continue;
    if (last?.role === "assistant" && message.role === "assistant" && !last.text) {
      last.text = message.text;
      last.steps.push(...message.steps);
    } else {
      messages.push(message);
    }
  }
  return messages;
};

const read = (file: string, start: number, end: number) =>
  readJsonLinesBetween<ITranscriptLine>(file, start, end);

/** What names a conversation is at its two ends. Between them there can be many megabytes. */
export const readEnds = (file: string) => {
  const { size } = fs.statSync(file);
  const start = read(file, 0, Math.min(size, EDGE));
  if (size <= EDGE) return start;
  // The first question can be longer than that, such as one with a picture.
  if (!toMessages(start).some((message) => message.role === "user")) return read(file, 0, size);
  return [...start, ...read(file, size - EDGE, size)];
};

/** The last part of a conversation, which is where it goes on. */
export const readLatest = (file: string) => {
  const { size } = fs.statSync(file);
  return { messages: toMessages(read(file, Math.max(0, size - LATEST), size)), isCut: size > LATEST };
};
