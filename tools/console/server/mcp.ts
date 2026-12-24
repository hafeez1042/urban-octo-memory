import path from "node:path";
import { z } from "zod";
import type { IMcpServer } from "../shared/types.ts";
import { UserError } from "./errors.ts";
import { ROOT } from "./paths.ts";
import { readJson, writeJson } from "./store.ts";

const FILE = path.join(ROOT, ".mcp.json");

interface IMcpEntry {
  type?: string;
  url?: string;
  command?: string;
  args?: string[];
}

interface IMcpFile {
  mcpServers?: Record<string, IMcpEntry>;
}

export const mcpInputSchema = z
  .object({
    name: z.string().regex(/^[\w-]{1,50}$/, "Use only letters, digits, - and _ in the name."),
    target: z.string().trim().min(1, "Enter a URL or a command.").max(500),
  })
  .strict();

const read = () => readJson<IMcpFile>(FILE, {});

export const listMcpServers = (): IMcpServer[] =>
  Object.entries(read().mcpServers ?? {}).map(([name, entry]) => ({
    name,
    target: entry.url ?? [entry.command, ...(entry.args ?? [])].join(" "),
  }));

/** Splits on spaces and keeps quoted parts together. */
const splitCommand = (text: string) => (text.match(/"[^"]*"|\S+/g) ?? []).map((part) => part.replaceAll('"', ""));

const toEntry = (target: string): IMcpEntry => {
  if (/^https?:\/\//.test(target)) return { type: "http", url: target };
  const [command, ...args] = splitCommand(target);
  return { command, args };
};

/** `.mcp.json` is committed, so everyone on the project gets the same servers. */
export const addMcpServer = ({ name, target }: z.infer<typeof mcpInputSchema>) => {
  const file = read();
  if (Object.hasOwn(file.mcpServers ?? {}, name)) throw new UserError(`“${name}” already exists.`, 409);
  writeJson(FILE, { ...file, mcpServers: { ...file.mcpServers, [name]: toEntry(target) } });
};

export const removeMcpServer = (name: string) => {
  const file = read();
  const mcpServers = Object.fromEntries(Object.entries(file.mcpServers ?? {}).filter(([key]) => key !== name));
  writeJson(FILE, { ...file, mcpServers });
};
