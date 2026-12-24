import { afterAll, beforeAll, expect, it } from "vitest";
import { startConsole, waitUntil, type IConsole } from "./helpers/startConsole.ts";

let app: IConsole;
beforeAll(async () => {
  app = await startConsole();
});
afterAll(() => app.stop());

/** An open page: collects what the server announces. */
const open = async () => {
  const closing = new AbortController();
  const { body, headers } = await fetch(`${app.url}/api/live`, { signal: closing.signal });
  let received = "";
  const listen = async (stream: AsyncIterable<Uint8Array>) => {
    for await (const chunk of stream) received += Buffer.from(chunk).toString();
  };
  listen(body as unknown as AsyncIterable<Uint8Array>).catch(() => undefined);
  return { type: headers.get("content-type"), received: () => received, close: () => closing.abort() };
};

it("tells every open page what changed, and goes on when one closes", async () => {
  const [first, second] = await Promise.all([open(), open()]);
  expect(first.type).toBe("text/event-stream");
  await app.call("POST", "/tasks", { title: "Something new", prompt: "" });
  await waitUntil("both know", () =>
    [first, second].every((page) => page.received().includes("data: tasks\n\n")),
  );
  expect(first.received()).not.toContain("data: chats");

  first.close();
  await app.call("POST", "/chats", { text: "Hello" });
  await waitUntil("the other one knows", () => second.received().includes("data: chats\n\n"));
  expect(first.received()).not.toContain("data: chats");
  second.close();
});
