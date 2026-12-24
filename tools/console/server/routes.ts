import { randomUUID } from "node:crypto";
import fs from "node:fs";
import * as z from "zod";
import {
  azureInputSchema,
  connect,
  listWorkItems,
  openPullRequest,
  pushBranch,
  pushSchema,
  readWorkItem,
} from "./azure.ts";
import { listChats, readChat, sendMessage, stopChat } from "./chats.ts";
import { UserError } from "./errors.ts";
import { hasChanges } from "./git.ts";
import { addMcpServer, listMcpServers, mcpInputSchema, removeMcpServer } from "./mcp.ts";
import { readPlan } from "./plan.ts";
import { removeTask, resumeTask, startNext, stopTask } from "./queue.ts";
import { forgetAzure, getPublicSettings, saveSettings, settingsPatchSchema } from "./settings.ts";
import { createTask, getTask, listTasks, readLog, updateTask } from "./tasks.ts";

const text = z.string().trim().max(100_000, "That is too long. Put it in a file, and name the file here.");
const messageSchema = z.object({ text: text.min(1, "Write a message.") }).strict();
const resumeSchema = z.object({ text: text.optional() }).strict();
const newTaskSchema = z
  .object({ title: z.string().trim().min(1, "Enter a title.").max(200), prompt: text })
  .strict();
const chatIdSchema = z.uuid();

export interface IRouteRequest {
  id: string;
  body: unknown;
}

type IHandler = (request: IRouteRequest) => unknown;

const start = async (input: Parameters<typeof createTask>[0]) => {
  const task = await createTask(input);
  startNext();
  return task;
};

/** Also brings a pull request that is already there up to date. */
const sendPullRequest = async (id: string) => {
  const task = getTask(id);
  if (task.status !== "done") throw new UserError("Only finished tasks can be sent.");
  if (fs.existsSync(task.worktree) && (await hasChanges(task.worktree))) {
    throw new UserError(`Commit your own changes in ${task.worktree} first.`);
  }
  const pullRequestUrl = await openPullRequest(task);
  updateTask(id, { pullRequestUrl, hasUnsentWork: false });
  return { pullRequestUrl };
};

/** `:id` is one path segment. Every body is validated before use. */
export const ROUTES: Record<string, IHandler> = {
  "GET /tasks": () => ({ tasks: listTasks(), plan: readPlan() }),
  "GET /tasks/:id": ({ id }) => ({ task: getTask(id), log: readLog(id) }),
  "POST /tasks": ({ body }) => start(newTaskSchema.parse(body)),
  "POST /tasks/:id/resume": ({ id, body }) => resumeTask(id, resumeSchema.parse(body).text || undefined),
  "POST /tasks/:id/stop": ({ id }) => stopTask(id),
  "POST /tasks/:id/pull-request": ({ id }) => sendPullRequest(id),
  "DELETE /tasks/:id": ({ id }) => removeTask(id),

  "GET /chats": () => listChats(),
  "GET /chats/:id": ({ id }) => readChat(chatIdSchema.parse(id)),
  "POST /chats": ({ body }) => {
    const id = randomUUID();
    sendMessage(id, messageSchema.parse(body).text);
    return { id };
  },
  "POST /chats/:id/messages": ({ id, body }) =>
    sendMessage(chatIdSchema.parse(id), messageSchema.parse(body).text),
  "POST /chats/:id/stop": ({ id }) => stopChat(id),

  "GET /settings": () => getPublicSettings(),
  "PATCH /settings": ({ body }) => {
    saveSettings(settingsPatchSchema.parse(body));
    startNext();
  },

  "GET /mcp-servers": () => listMcpServers(),
  "POST /mcp-servers": ({ body }) => addMcpServer(mcpInputSchema.parse(body)),
  "DELETE /mcp-servers/:id": ({ id }) => removeMcpServer(id),

  "POST /azure/connect": ({ body }) => connect(azureInputSchema.parse(body)),
  "DELETE /azure/connect": () => forgetAzure(),
  "POST /azure/push": ({ body }) => pushBranch(pushSchema.parse(body)),
  "GET /azure/work-items": () => listWorkItems(),
  "POST /azure/work-items/:id/import": async ({ id }) =>
    start(await readWorkItem(z.coerce.number().int().positive().parse(id))),
};
