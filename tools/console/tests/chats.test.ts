import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toReadRule } from "../server/claude.ts";
import type { IChat, IChatSummary, ITask } from "../shared/types.ts";
import { startConsole, waitUntil, type IConsole } from "./helpers/startConsole.ts";

let app: IConsole;
beforeAll(async () => {
  app = await startConsole();
});
afterAll(() => app.stop());

const start = async (text: string) => (await app.call<{ id: string }>("POST", "/chats", { text })).body.id;
const read = async (id: string) => (await app.call<IChat>("GET", `/chats/${id}`)).body;
const list = async () => (await app.call<IChatSummary[]>("GET", "/chats")).body;
const answered = (id: string) =>
  waitUntil("the answer", async () => {
    const chat = await read(id);
    return !chat.isRunning && chat;
  });

/** A conversation as Claude Code stores it when it was held in a terminal. */
const store = (cwd: string, lines: object[]) => {
  const id = randomUUID();
  const folder = path.join(app.home, "claude/projects", cwd.replaceAll(/[^a-zA-Z0-9]/g, "-"));
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(
    path.join(folder, `${id}.jsonl`),
    lines.map((line) => JSON.stringify({ cwd, ...line })).join("\n"),
  );
  return id;
};
const said = (type: "user" | "assistant", content: unknown) => ({ type, message: { content } });

describe("chats", () => {
  it("start, continue and appear in the list", async () => {
    const id = await start("Hello there");
    expect((await read(id)).messages[0]).toEqual({ role: "user", text: "Hello there", steps: [] });
    expect((await answered(id)).messages).toEqual([
      { role: "user", text: "Hello there", steps: [] },
      { role: "assistant", text: "Answer to **Hello there**", steps: ["Bash: Look around"] },
    ]);

    // As in a terminal, except that the access token stays unread.
    const { args = [] } = app.claudeCalls()[0] ?? {};
    const token = toReadRule(path.join(app.root, ".pm/console/settings.json"));
    expect(args[args.indexOf("--disallowedTools") + 1]).toBe(token);

    await app.call("POST", `/chats/${id}/messages`, { text: "And again" });
    expect((await answered(id)).messages.map((message) => message.text)).toEqual([
      "Hello there",
      "Answer to **Hello there**",
      "And again",
      "Answer to **And again**",
    ]);
    expect(await list()).toMatchObject([{ id, title: "Hello there", isRunning: false }]);
  });

  it("can be stopped, and go on afterwards", async () => {
    const id = await start("Please be slow");
    expect((await read(id)).messages).toEqual([{ role: "user", text: "Please be slow", steps: [] }]);
    expect((await list())[0]).toMatchObject({ id, title: "Please be slow", isRunning: true });
    expect((await app.call("POST", `/chats/${id}/messages`, { text: "Hurry" })).status).toBe(409);
    await waitUntil("Claude works", () => app.claudeCalls().some((call) => call.prompt === "Please be slow"));
    await waitUntil("it is stored", () => {
      const folder = path.join(app.home, "claude/projects", app.root.replaceAll(/[^a-zA-Z0-9]/g, "-"));
      return fs.existsSync(path.join(folder, `${id}.jsonl`));
    });
    await app.call("POST", `/chats/${id}/stop`);
    const stopped = await answered(id);
    expect(stopped.error).toBeUndefined();
    expect(stopped.messages).toHaveLength(1);
    await app.call("POST", `/chats/${id}/messages`, { text: "Now quickly" });
    expect((await answered(id)).messages.at(-1)?.text).toBe("Answer to **Now quickly**");
  });

  it("cannot go on when their folder was removed", async () => {
    const id = store(path.join(app.root, "removed"), [said("user", "In a folder that is gone")]);
    const answer = await app.call("POST", `/chats/${id}/messages`, { text: "Go on" });
    expect(answer).toEqual({ status: 410, body: { message: "The folder of this chat was removed." } });
  });

  it("say what went wrong, until the next message", async () => {
    const id = await start("Please break down");
    expect((await answered(id)).error).toBe("Claude stopped: Something broke");
    await app.call("POST", `/chats/${id}/messages`, { text: "Try again" });
    expect((await answered(id)).error).toBeUndefined();
  });

  it("include those from the terminal, without the notes Claude Code adds", async () => {
    const id = store(app.root, [
      said("user", "<system-reminder>Internal</system-reminder>Why is it slow?"),
      { ...said("user", "Not said by a person"), isMeta: true },
      said("assistant", [
        { type: "tool_use", name: "Read", input: { file_path: path.join(app.root, "src/a.ts") } },
      ]),
      said("user", [{ type: "tool_result", content: "file" }]),
      { ...said("assistant", [{ type: "text", text: "From a helper" }]), isSidechain: true },
      said("assistant", [{ type: "text", text: "An index is missing." }]),
      { type: "ai-title", aiTitle: "Slow list" },
    ]);
    const chat = await read(id);
    expect(chat.title).toBe("Slow list");
    expect(chat.messages).toEqual([
      { role: "user", text: "Why is it slow?", steps: [] },
      { role: "assistant", text: "An index is missing.", steps: [`Read: ${path.join("src", "a.ts")}`] },
    ]);
  });

  it("show only the latest messages of a very long one", async () => {
    const lines = Array.from({ length: 150 }, (_, index) => [
      said("user", `Q${index}`),
      said("assistant", `A${index}`),
    ]);
    const chat = await read(store(app.root, lines.flat()));
    expect(chat.hasEarlier).toBe(true);
    expect(chat.messages).toHaveLength(200);
    expect(chat.messages.at(-1)?.text).toBe("A149");
  });

  it("keep their name however long they are", async () => {
    const answers = Array.from({ length: 300 }, () =>
      said("assistant", [{ type: "text", text: "x".repeat(1000) }]),
    );
    const titleOf = async (...lines: object[]) => {
      const id = store(app.root, lines);
      return (await list()).find((chat) => chat.id === id)?.title;
    };
    expect(await titleOf(said("user", "How long?"), ...answers)).toBe("How long?");
    expect(
      await titleOf(said("user", "How long?"), ...answers, { type: "ai-title", aiTitle: "Length" }),
    ).toBe("Length");
    expect(
      await titleOf({ type: "custom-title", customTitle: "Mine" }, said("user", "Q"), {
        type: "ai-title",
        aiTitle: "Its",
      }),
    ).toBe("Mine");
    const picture = { type: "image", source: { data: "x".repeat(200_000) } };
    expect(await titleOf(said("user", [picture, { type: "text", text: "What is this?" }]), ...answers)).toBe(
      "What is this?",
    );
  });

  it("show the end of one that is too long to read as a whole", async () => {
    const big = said("user", [{ type: "tool_result", content: "x".repeat(1_000_000) }]);
    const id = store(app.root, [
      said("user", "Start"),
      big,
      big,
      big,
      big,
      big,
      said("assistant", "The end"),
    ]);
    const chat = await read(id);
    expect(chat).toMatchObject({ title: "Start", hasEarlier: true });
    expect(chat.messages).toEqual([{ role: "assistant", text: "The end", steps: [] }]);
  });

  it("leave out other projects, tasks, and conversations without words", async () => {
    const inside = store(path.join(app.root, "tools"), [said("user", "In a folder of the project")]);
    const outside = [
      store(`${app.root}-other`, [said("user", "Another project")]),
      store(app.root, [{ type: "queue-operation" }]),
    ];
    const { body: task } = await app.call<ITask>("POST", "/tasks", { title: "Build it", prompt: "" });
    await app.waitFor(task.id, "done");
    const { sessionId = "" } = (await app.readTask(task.id)).task;

    const ids = (await list()).map((chat) => chat.id);
    expect(ids).toContain(inside);
    for (const id of [...outside, sessionId]) {
      expect(ids).not.toContain(id);
      expect((await app.call("GET", `/chats/${id}`)).status).toBe(404);
    }
  });
});
