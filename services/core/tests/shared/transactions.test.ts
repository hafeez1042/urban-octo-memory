import { Transaction } from "sequelize";
import { afterEach, describe, expect, it, vi } from "vitest";
import { eventBus, type IDomainEvent } from "@repo/backend/lib/events/eventBus";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { registerSubscribers } from "../../src/subscribers";
import { signInAs } from "../helpers/client";
import { useLogs } from "../helpers/logs";
import { noteRepository, noteService, useNotes } from "../helpers/notes";

useNotes();
const logs = useLogs();
afterEach(registerSubscribers);
afterEach(() => void vi.restoreAllMocks());
const alice = signInAs("alice");
const admin = signInAs("root", UserRoleEnum.ADMIN);

/** Every event raised from now on. */
const listen = () => {
  const events: IDomainEvent[] = [];
  eventBus.subscribe("*", (event) => void events.push(event));
  return events;
};
async function failToCommit(this: Transaction) {
  await this.rollback();
  throw new Error("connection lost");
}
const auditedEvents = async () => {
  const { data } = (await admin.list("/audit-logs", { filter: { event: { startsWith: "test_note." } } }))
    .body;
  return data.map((entry: { event: string }) => entry.event);
};

describe("events", () => {
  it("tell what happened, after it is saved", async () => {
    await alice.get("/me");
    const events = listen();
    const seen: unknown[] = [];
    eventBus.subscribe("test_note.created", async () => {
      seen.push((await noteRepository.getAll({ deleted: true })).length);
    });

    const { id } = (await alice.post("/test-notes").send({ title: "Event" })).body.data;
    await alice.patch(`/test-notes/${id}`).send({ title: "Changed", pages: null });
    await alice.delete(`/test-notes/${id}`);
    await eventBus.idle();

    expect(events.map(({ name, payload }) => [name, payload])).toMatchObject([
      ["test_note.created", { id, item: { title: "Event" } }],
      ["test_note.updated", { id, item: { title: "Changed" }, changed: ["title"] }],
      ["test_note.deleted", { id }],
    ]);
  });

  it("reach other systems only when the change can no longer be taken back", async () => {
    await alice.get("/me");
    const events = listen();
    const commit = vi.spyOn(Transaction.prototype, "commit").mockImplementationOnce(failToCommit);
    expect((await alice.post("/test-notes").send({ title: "Never saved" })).status).toBe(500);
    await eventBus.idle();
    expect(commit).toHaveBeenCalledOnce();
    expect(events).toEqual([]);
    expect((await alice.get("/test-notes")).body.data).toEqual([]);
  });

  it("stay out when saving changes nothing", async () => {
    const { id } = (await alice.post("/test-notes").send({ title: "Same" })).body.data;
    const events = listen();
    for (const body of [{ title: "Same" }, {}]) {
      expect((await alice.patch(`/test-notes/${id}`).send(body)).status).toBe(200);
    }
    expect(events).toEqual([]);
    expect(await auditedEvents()).toEqual(["test_note.created"]);
  });

  it("do not fail the request when a handler fails after the commit", async () => {
    eventBus.subscribe("*", () => {
      throw new Error("mail server down");
    });
    expect((await alice.post("/test-notes").send({ title: "Saved" })).status).toBe(201);
    expect((await alice.get("/test-notes")).body.meta.total).toBe(1);
    const failure = logs.entries().find((entry) => entry.message === "Event handler failed");
    expect(failure).toMatchObject({
      event: "user.created",
      error: expect.stringContaining("mail server down"),
    });
  });

  it("cannot be raised outside a transaction, where a failure could not take them back", () => {
    expect(() => eventBus.publishAfterCommit("test_note.created", { id: "1" })).toThrow("runInTransaction");
  });

  it("are finished before the API stops", async () => {
    let isMailSent = false;
    eventBus.subscribe("test_note.created", async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      isMailSent = true;
    });
    await alice.post("/test-notes").send({ title: "Mail" });
    expect(isMailSent).toBe(false);
    await eventBus.idle();
    expect(isMailSent).toBe(true);
  });
});

describe("a failing step", () => {
  it.each([
    ["creating", (id: string) => alice.post("/test-notes").send({ title: `After ${id}` })],
    ["changing", (id: string) => alice.patch(`/test-notes/${id}`).send({ title: "After" })],
    ["deleting", (id: string) => alice.delete(`/test-notes/${id}`)],
  ])("takes back %s, its audit entry and its event", async (_name, send) => {
    const { id } = (await alice.post("/test-notes").send({ title: "Before" })).body.data;
    const events = listen();
    eventBus.subscribeBeforeCommit(() => {
      throw new Error("boom");
    });

    expect((await send(id)).status).toBe(500);
    expect(events).toEqual([]);
    const { body } = await alice.get("/test-notes");
    expect(body.data).toMatchObject([{ title: "Before", deleted_at: null, deleted_by: null }]);
    registerSubscribers();
    expect(await auditedEvents()).toEqual(["test_note.created"]);
  });

  it("takes back every write of a service method", async () => {
    const work = noteRepository.runInTransaction(async () => {
      await noteService.create({ title: "one" });
      await noteService.bulkCreate([{ title: "two" }, { title: "three" }]);
      throw new Error("boom");
    });
    await expect(work).rejects.toThrow("boom");
    expect((await admin.get("/test-notes")).body.meta.total).toBe(0);
    expect(await auditedEvents()).toEqual([]);
  });
});
