import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { IAuditLog } from "@repo/types/lib/schema/auditLog";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { AuditLog } from "../../src/models/auditLog.model";
import { signInAs } from "../helpers/client";
import { useNotes } from "../helpers/notes";

useNotes();
const alice = signInAs("alice");
const admin = signInAs("root", UserRoleEnum.ADMIN);

const addNote = (title: string) => alice.post("/test-notes").send({ title });

describe("audit log", () => {
  it("records who changed what in which request, without the values", async () => {
    const { id } = (await addNote("Private")).body.data;
    await alice
      .patch(`/test-notes/${id}`)
      .set("X-Request-Id", "trace-7")
      .send({ title: "Private 2", pages: null });
    await admin.delete(`/test-notes/${id}`);
    const aliceId = (await alice.get("/me")).body.data.id;

    const response = await admin.list("/audit-logs", { filter: { entity_id: { eq: id } } });
    expect(response.body.data).toMatchObject([
      { event: "test_note.deleted", actor_name: "root", changed: [] },
      { event: "test_note.updated", changed: ["title"], actor_id: aliceId, request_id: "trace-7" },
      { event: "test_note.created", actor_name: "alice", actor_id: aliceId, changed: [] },
    ]);
    expect(JSON.stringify(response.body)).not.toContain("Private");
  });

  it("walks every entry once, newest first, while new ones arrive", async () => {
    for (let index = 0; index < 5; index += 1) await addNote(`n${index}`);
    await admin.get("/me");
    const seen: IAuditLog[] = [];
    let cursor: string | undefined;
    do {
      const { body } = await admin.list("/audit-logs", { limit: 2, cursor });
      seen.push(...body.data);
      cursor = body.meta.nextCursor ?? undefined;
      await addNote("arrives mid-walk");
    } while (cursor);

    // Two sign-ups plus five notes existed when the walk began.
    expect(seen).toHaveLength(7);
    expect(new Set(seen.map((entry) => entry.id)).size).toBe(7);
    const times = seen.map((entry) => Date.parse(String(entry.created_at)));
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  it("has no moment of change to ask for, because entries never change", async () => {
    const response = await admin.list("/audit-logs", { updatedSince: "2026-01-01T00:00:00Z" });
    expect(response.status).toBe(422);
    expect(response.body.validationErrors).toHaveProperty(["query.updatedSince"]);
  });

  it("finds entries by event and by person", async () => {
    const entry = { entity_id: null, changed: [], actor_id: null, request_id: null };
    await AuditLog.bulkCreate([
      { ...entry, id: randomUUID(), event: "invoice.paid", actor_name: "Carol" },
      { ...entry, id: randomUUID(), event: "invoice.sent", actor_name: "Dave" },
    ]);
    const find = async (q: string) =>
      (await admin.list("/audit-logs", { q })).body.data.map((item: IAuditLog) => item.event);
    expect(await find("PAID")).toEqual(["invoice.paid"]);
    expect(await find("dav")).toEqual(["invoice.sent"]);
    expect(await find("nobody")).toEqual([]);
  });
});
