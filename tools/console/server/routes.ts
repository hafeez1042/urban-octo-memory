import { randomUUID } from "node:crypto";
import { z } from "zod";
import { listWorkItems, openPullRequest, pushCurrentBranch, readWorkItem, testConnection } from "./azure.ts";
import { listChats, readChat, sendMessage, stopChat } from "./chats.ts";
import { UserError } from "./errors.ts";
import { addMcpServer, listMcpServers, mcpInputSchema, removeMcpServer } from "./mcp.ts";
import { readPlan } from "./plan.ts";
import { removeTask, resumeTask, startNext, stopTask } from "./queue.ts";
import { getPublicSettings, saveSettings, settingsPatchSchema } from "./settings.ts";
import { createTask, getTask, listTasks, readLog, updateTask } from "./tasks.ts";

const text = z.string().trim().min(1).max(20_000);
const newTaskSchema = z.object({ title: z.string().trim().min(1).max(200), prompt: z.string().trim().max(20_000) });
const guidanceSchema = z.object({ guidance: z.string().trim().max(20_000).optional() });
const chatIdSchema = z.uuid();

export interface IRouteRequest {
  id: string;
  body: unknown;
}

type IHandler = (request: IRouteRequest) => unknown;

const importWorkItem = async (id: string) => {
  const task = createTask(await readWorkItem(z.coerce.number().int().positive().parse(id)));
  startNext();
  return task;
};

const createPullRequest = async (id: string) => {
  const task = getTask(id);
  if (task.status !== "done") throw new UserError("Only finished tasks can be sent.");
  const pullRequestUrl = await openPullRequest(task);
  updateTask(id, { pullRequestUrl });
  return { pullRequestUrl };
};

/** `:id` is one path segment. Every body is validated before use. */
export const ROUTES: Record<string, IHandler> = {
  "GET /tasks": () => ({ tasks: listTasks(), plan: readPlan() }),
  "GET /tasks/:id": ({ id }) => ({ task: getTask(id), log: readLog(id) }),
  "POST /tasks": ({ body }) => {
    const task = createTask(newTaskSchema.parse(body));
    startNext();
    return task;
  },
  "POST /tasks/:id/resume": ({ id, body }) => resumeTask(id, guidanceSchema.parse(body).guidance || undefined),
  "POST /tasks/:id/stop": ({ id }) => stopTask(id),
  "POST /tasks/:id/pull-request": ({ id }) => createPullRequest(id),
  "DELETE /tasks/:id": ({ id }) => removeTask(id),

  "GET /chats": () => listChats(),
  "GET /chats/:id": ({ id }) => readChat(chatIdSchema.parse(id)),
  "POST /chats": ({ body }) => {
    const id = randomUUID();
    sendMessage(id, z.object({ text }).parse(body).text);
    return { id };
  },
  "POST /chats/:id/messages": ({ id, body }) =>
    sendMessage(chatIdSchema.parse(id), z.object({ text }).parse(body).text),
  "POST /chats/:id/stop": ({ id }) => stopChat(id),

  "GET /settings": () => getPublicSettings(),
  "PATCH /settings": ({ body }) => {
    saveSettings(settingsPatchSchema.parse(body));
    startNext();
  },

  "GET /mcp-servers": () => listMcpServers(),
  "POST /mcp-servers": ({ body }) => addMcpServer(mcpInputSchema.parse(body)),
  "DELETE /mcp-servers/:id": ({ id }) => removeMcpServer(id),

  "POST /azure/test": () => testConnection(),
  "POST /azure/push": () => pushCurrentBranch(),
  "GET /azure/work-items": () => listWorkItems(),
  "POST /azure/work-items/:id/import": ({ id }) => importWorkItem(id),
};
