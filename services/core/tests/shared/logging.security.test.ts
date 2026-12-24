import request from "supertest";
import { describe, expect, it } from "vitest";
import { requestContext } from "@repo/backend/lib/context/requestContext";
import { logger } from "@repo/backend/lib/helpers/logger";
import { app, devToken, MISSING_ID, signInAs } from "../helpers/client";
import { useLogs } from "../helpers/logs";
import { Note, noteRepository, useNotes } from "../helpers/notes";

useNotes();
const logs = useLogs();

describe("the log", () => {
  it("has one line per request, with who and what but not the search text", async () => {
    const response = await signInAs("alice").list("/me", { q: "private words" });
    const entries = logs.entries().filter((entry) => entry.message === "request");
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      actorId: response.body.data.id,
      level: "info",
      method: "GET",
      path: "/api/v1/me",
      status: 200,
      requestId: response.headers["x-request-id"],
    });
    expect(logs.text()).not.toMatch(/private|words/);
  });

  it("tells who was refused what", async () => {
    const { id } = (await signInAs("alice").get("/me")).body.data;
    await signInAs("alice").list("/audit-logs", { q: "private words" });
    const denied = logs.entries().find((entry) => entry.message === "Access denied");
    expect(denied).toMatchObject({ level: "warn", method: "GET", path: "/api/v1/audit-logs", actorId: id });
    expect(logs.text()).not.toContain("private");
  });

  it.each(["a b", "<script>", "x".repeat(65), "ä"])(
    "takes no odd request id such as %s",
    async (requestId) => {
      const response = await request(app).get("/api/v1/health").set("X-Request-Id", encodeURI(requestId));
      expect(response.headers["x-request-id"]).toMatch(/^[\da-f-]{36}$/);
    },
  );

  it("keeps the request id a proxy has given", async () => {
    const response = await request(app).get("/api/v1/health").set("X-Request-Id", "gateway-7");
    expect(response.headers["x-request-id"]).toBe("gateway-7");
    expect(logs.entries()[0]).toMatchObject({ requestId: "gateway-7" });
  });

  it("never contains a token, also when it is refused", async () => {
    const good = devToken("alice", "member");
    const bad = "eyJhbGciOiJub25lIn0.e30.";
    for (const token of [good, bad]) {
      await request(app).get("/api/v1/me").set("Authorization", `Bearer ${token}`);
    }
    expect(logs.text()).toContain("Rejected credential");
    expect(logs.text()).not.toContain(good);
    expect(logs.text()).not.toContain(bad);
  });

  it("hides secrets at any depth, in lists and in errors", () => {
    logger.info("call", {
      headers: { Authorization: "Bearer s3cret", accept: "json" },
      attempts: [{ password: "s3cret" }, { apiKey: "s3cret", api_key: "s3cret" }],
      refreshToken: "s3cret",
      url: "postgres://app:s3cret@db/app",
      error: new Error("cannot reach postgres://app:s3cret@db", {
        cause: new Error("redis://:s3cret@cache"),
      }),
    });
    expect(logs.text()).not.toContain("s3cret");
    expect(logs.entries()[0]).toMatchObject({
      headers: { Authorization: "[redacted]", accept: "json" },
      url: "postgres://app:[redacted]@db/app",
    });
  });

  it("names the rule of the database that refused a row, but not the values", async () => {
    const twice = [1, 2].map(() => ({ id: MISSING_ID, title: "Private title" }));
    logger.warn("refused", { error: await Note.bulkCreate(twice).catch((error: unknown) => error) });
    expect(logs.text()).toContain("test_notes_pkey");

    const rows = [{ title: "Private title" }, { title: null as never }];
    logger.warn("refused", { error: await noteRepository.bulkCreate(rows).catch((error: unknown) => error) });
    expect(logs.text()).toContain("TestNote.title cannot be null");
    expect(logs.text()).not.toMatch(new RegExp(`Private|${MISSING_ID}`));
  });

  it("shows the first of many errors in one, and survives errors that cause each other", () => {
    const many = Array.from({ length: 1000 }, (_, index) => new Error(`row ${index}.`));
    logger.error("import", { error: new AggregateError(many) });
    expect(logs.text()).toContain("row 4.");
    expect(logs.text()).not.toContain("row 5.");
    expect(logs.text()).toContain("and 995 more");

    const [first, second] = [new Error("chicken"), new Error("egg")];
    first.cause = second;
    second.cause = first;
    logger.error("odd", { error: first });
    expect(logs.text()).toMatch(/Error: chicken[^]*Caused by: Error: egg/);
  });

  it("cannot be forged with a line break", () => {
    logger.info('x\n{"level":"error","message":"forged"}');
    expect(logs.text().split("\n")).toHaveLength(1);
  });

  it("accepts any value a caller may pass", () => {
    const circular: Record<string, unknown> = { count: 5n };
    circular.self = circular;
    logger.info("odd", { circular, nothing: null, list: [new Error("inner")] });
    expect(logs.entries()[0]).toMatchObject({ circular: { count: "5" }, nothing: null });
    expect(logs.text()).toContain("Error: inner");
  });

  it("names the request and the person for everything logged on the way", () => {
    const actor = { id: "person-1" } as never;
    requestContext.run({ requestId: "trace-3", actor }, () => logger.info("deep inside"));
    logger.info("outside");
    const [inside, outside] = logs.entries();
    expect(inside).toMatchObject({ requestId: "trace-3", actorId: "person-1" });
    expect(outside).not.toHaveProperty("requestId");
  });
});
