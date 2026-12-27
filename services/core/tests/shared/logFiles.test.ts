import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logToFiles } from "@repo/backend/lib/helpers/logFiles";
import { logger } from "@repo/backend/lib/helpers/logger";
import { MISSING_ID, signInAs } from "../helpers/client";
import { useLogs } from "../helpers/logs";
import { useNotes } from "../helpers/notes";

useNotes();
const logs = useLogs();

const TODAY = "2026-03-31";
const YESTERDAY = "2026-03-30";
let home = "";
let folder = "";
beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), "logs-"));
  folder = path.join(home, "not/there/yet");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T10:00:00Z`) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  fs.rmSync(home, { recursive: true });
});

const read = (name: string, day = TODAY) => {
  const text = fs.readFileSync(path.join(folder, `${name}-${day}.log`), "utf8");
  expect(text.endsWith("\n")).toBe(true);
  return text
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as Record<string, unknown>);
};
const messages = (name: string, day?: string) => read(name, day).map((entry) => entry.message);

describe("the log files", () => {
  it("hold everything in one, and the errors in another as well", async () => {
    const close = logToFiles({ folder, keepDays: 30 });
    logger.info("hello", { password: "s3cret" });
    logger.warn("careful");
    logger.error("broken", { error: new Error("why") });
    await close();
    expect(messages("app")).toEqual(["hello", "careful", "broken"]);
    expect(read("app")[0]).toMatchObject({ level: "info", password: "[redacted]" });
    expect(messages("error")).toEqual(["broken"]);
    expect(read("error")[0]?.error).toContain("Error: why");
    expect(fs.readdirSync(folder).sort()).toEqual([`app-${TODAY}.log`, `error-${TODAY}.log`]);
  });

  it("lose nothing when much is written at once, right before the end", async () => {
    const close = logToFiles({ folder, keepDays: 30 });
    const texts = Array.from({ length: 5000 }, (_, index) => `line ${index}`);
    for (const text of texts) logger.info(text);
    await close();
    expect(messages("app")).toEqual(texts);
  });

  it("begin again every day, and are added to when the application starts again", async () => {
    vi.setSystemTime(new Date(`${YESTERDAY}T23:59:00Z`));
    const close = logToFiles({ folder, keepDays: 30 });
    logger.info("before midnight");
    await expect.poll(() => fs.existsSync(path.join(folder, `app-${YESTERDAY}.log`))).toBe(true);
    vi.setSystemTime(new Date(`${TODAY}T00:01:00Z`));
    logger.info("after midnight");
    await close();
    const closeAgain = logToFiles({ folder, keepDays: 30 });
    logger.info("started again");
    await closeAgain();
    expect(messages("app", YESTERDAY)).toEqual(["before midnight"]);
    expect(messages("app")).toEqual(["after midnight", "started again"]);
  });

  it("are deleted after the days that were set, also those of the other containers", async () => {
    fs.mkdirSync(folder, { recursive: true });
    const old = ["app-2026-02-28.log", "web-2026-02-28.log", "postgres-2025-12-31.log"];
    const kept = [
      "app-2026-03-01.log",
      "web-2026-03-29.log",
      "invoice-2020-01-01.log",
      "app-2020-01-01.log.txt",
    ];
    for (const name of [...old, ...kept]) fs.writeFileSync(path.join(folder, name), "x\n");
    const close = logToFiles({ folder, keepDays: 30 });
    logger.info("hello");
    await close();
    expect(fs.readdirSync(folder).sort()).toEqual([...kept, `app-${TODAY}.log`].sort());
  });

  it("are written also when an old one cannot be deleted", async () => {
    const said = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    fs.mkdirSync(path.join(folder, "app-2020-01-01.log/a-folder"), { recursive: true });
    const close = logToFiles({ folder, keepDays: 30 });
    logger.info("hello");
    await close();
    expect(messages("app")).toEqual(["hello"]);
    expect(said.mock.calls.map(String)).toEqual([expect.stringContaining("Cannot delete old log files")]);
  });

  it("do not stop the application when they cannot be written, and go on when they can", async () => {
    const said = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    fs.writeFileSync(path.join(home, "not"), "a file where the folder should be");
    const close = logToFiles({ folder, keepDays: 30 });
    logger.info("lost");
    await expect.poll(() => said.mock.calls.length).toBe(1);
    logger.info("lost as well");
    fs.rmSync(path.join(home, "not"));
    await expect
      .poll(() => {
        logger.info("written");
        return fs.existsSync(folder) && fs.readdirSync(folder);
      })
      .toEqual([`app-${TODAY}.log`]);
    await close();
    expect(said.mock.calls.map(String)).toEqual([expect.stringContaining('Cannot write the log file "app"')]);
    expect(messages("app")).toContain("written");
  });

  it("say who changed what, but not to which value", async () => {
    const close = logToFiles({ folder, keepDays: 30 });
    const alice = signInAs("alice");
    const { id: actorId } = (await alice.get("/me")).body.data;
    const created = await alice.post("/test-notes").send({ title: "Private title" });
    const { id } = created.body.data;
    await alice.patch(`/test-notes/${id}`).send({ title: "Another private title" });
    await alice.delete(`/test-notes/${id}`);
    await alice.delete(`/test-notes/${MISSING_ID}`);
    await close();
    const changes = read("audit").filter((entry) => entry.entityId === id);
    const requestId = created.headers["x-request-id"];
    expect(changes).toMatchObject([
      { message: "Data changed", event: "test_note.created", actorId, requestId },
      { event: "test_note.updated", actorId, changed: ["title"] },
      { event: "test_note.deleted", actorId },
    ]);
    expect(messages("app")).toContain("Data changed");
    expect(JSON.stringify([read("audit"), read("app")])).not.toContain("rivate title");
  });

  it("say who changed what also when only errors are asked for", async () => {
    const { level } = logger;
    logger.level = "error";
    const close = logToFiles({ folder, keepDays: 30 });
    await signInAs("alice").post("/test-notes").send({ title: "Private title" });
    await close();
    logger.level = level;
    expect(read("audit").map((entry) => entry.event)).toEqual(["user.created", "test_note.created"]);
    expect(fs.readdirSync(folder)).toEqual([`audit-${TODAY}.log`]);
  });
});

describe("a refused request", () => {
  it("is a warning, with the reason", async () => {
    const alice = signInAs("alice");
    await alice.get(`/test-notes/${MISSING_ID}`);
    await alice.post("/test-notes").send({ title: "" });
    const refused = logs.entries().filter((entry) => entry.message === "request");
    expect(refused).toMatchObject([
      { level: "warn", status: 404, code: "not_found" },
      { level: "warn", status: 422, code: "validation_failed" },
    ]);
  });
});
