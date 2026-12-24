import { describe, expect, it } from "vitest";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { MISSING_ID, signInAs } from "../helpers/client";

const PATH = "/example-tasks";
const alice = signInAs("alice");

const createTask = async (title: string) => (await alice.post(PATH).send({ title })).body.data;

describe("example tasks", () => {
  it("creates a task and returns the standard envelope", async () => {
    const response = await alice.post(PATH).set("X-Request-Id", "trace-1").send({ title: "Write docs" });

    expect(response.status).toBe(201);
    expect(response.headers["x-request-id"]).toBe("trace-1");
    expect(response.body).toMatchObject({
      version: "v1",
      success: true,
      requestId: "trace-1",
      data: { title: "Write docs", description: "", completed: false },
    });
    expect(response.body.data.created_by).toBeTruthy();
  });

  it("reports every invalid field", async () => {
    const response = await alice.post(PATH).send({ title: " ", completed: "maybe" });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("validation_failed");
    expect(Object.keys(response.body.validationErrors).sort()).toEqual(["completed", "title"]);
  });

  it("changes only the fields that were sent", async () => {
    const task = await createTask("Before");
    await alice.patch(`${PATH}/${task.id}`).send({ completed: true, description: "Keep me" });
    const response = await alice.patch(`${PATH}/${task.id}`).send({ title: "After" });

    expect(response.body.data).toMatchObject({ title: "After", completed: true, description: "Keep me" });
  });

  it("returns 404 for a missing record on every verb", async () => {
    const responses = [
      await alice.get(`${PATH}/${MISSING_ID}`),
      await alice.patch(`${PATH}/${MISSING_ID}`).send({ title: "x" }),
      await alice.delete(`${PATH}/${MISSING_ID}`),
    ];
    expect(responses.map((response) => response.status)).toEqual([404, 404, 404]);
  });

  it("returns 400 for malformed JSON", async () => {
    const response = await alice.post(PATH).set("Content-Type", "application/json").send("{bad");
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("bad_request");
  });

  it("soft-deletes", async () => {
    const task = await createTask("Gone");
    expect((await alice.delete(`${PATH}/${task.id}`)).status).toBe(200);

    expect((await alice.get(PATH)).body.data).toEqual([]);
    const withDeleted = await alice.list(PATH, { deleted: true });
    expect(withDeleted.body.data[0]).toMatchObject({ id: task.id, deleted_by: task.created_by });
  });
});

describe("offset pagination", () => {
  it("pages, sorts, filters and counts", async () => {
    for (const title of ["a1", "a2", "a3", "b1"]) await createTask(title);
    const page = await alice.list(PATH, {
      filter: { title: { startsWith: "a" } },
      orderBy: "title",
      limit: 2,
      skip: 2,
    });

    expect(page.body.data.map((task: { title: string }) => task.title)).toEqual(["a3"]);
    expect(page.body.meta).toEqual({ total: 3, limit: 2, skip: 2 });
  });

  it("applies the default limit when none is sent", async () => {
    expect((await alice.get(PATH)).body.meta).toEqual({ total: 0, limit: 50, skip: 0 });
  });

  it("treats wildcards in search as plain text", async () => {
    await createTask("100% done");
    await createTask("100 done");
    expect((await alice.list(PATH, { q: "100%" })).body.meta.total).toBe(1);
  });

  it("refuses a cursor", async () => {
    expect((await alice.list(PATH, { cursor: "abc" })).status).toBe(422);
  });
});

describe("cursor pagination", () => {
  const admin = signInAs("root", UserRoleEnum.ADMIN);

  it("walks every audit entry once, newest first, while new ones arrive", async () => {
    for (let index = 0; index < 5; index += 1) await createTask(`t${index}`);
    await admin.get("/me");
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await admin.list("/audit-logs", { limit: 2, cursor });
      expect(page.status).toBe(200);
      expect(page.body.meta.total).toBeUndefined();
      seen.push(...page.body.data.map((entry: { id: string }) => entry.id));
      cursor = page.body.meta.nextCursor ?? undefined;
      await createTask("arrives mid-walk");
    } while (cursor);

    // Two sign-ups plus five tasks existed when the walk began.
    expect(seen).toHaveLength(7);
    expect(new Set(seen).size).toBe(7);
  });

  it("refuses skip, sorting and a tampered cursor", async () => {
    const statuses = [];
    for (const query of [{ skip: 5 }, { orderBy: "event" }, { cursor: "!!" }]) {
      statuses.push((await admin.list("/audit-logs", query)).status);
    }
    expect(statuses).toEqual([422, 422, 400]);
  });
});
