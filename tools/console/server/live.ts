import type { ServerResponse } from "node:http";

export type ITopic = "tasks" | "chats";

const clients = new Set<ServerResponse>();

export const addLiveClient = (response: ServerResponse) => {
  response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
  response.write("\n");
  clients.add(response);
  response.on("close", () => clients.delete(response));
};

const DELAY_MS = 150;
const waiting = new Set<ITopic>();

/** Tells open pages to reload a topic. Bursts, such as a streaming answer, become one message. */
export const announce = (topic: ITopic) => {
  if (waiting.has(topic)) return;
  waiting.add(topic);
  setTimeout(() => {
    waiting.delete(topic);
    for (const client of clients) client.write(`data: ${topic}\n\n`);
  }, DELAY_MS);
};
