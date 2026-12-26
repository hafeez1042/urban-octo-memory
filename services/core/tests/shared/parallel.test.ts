import { describe, expect, it } from "vitest";
import { requestContext } from "@repo/backend/lib/context/requestContext";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { sequelize } from "../../src/config/database";
import { signInAs } from "../helpers/client";
import { noteRepository, useNotes } from "../helpers/notes";

const alice = signInAs("alice");
const admin = signInAs("root", UserRoleEnum.ADMIN);

const countWaiting = async () => {
  const sql = "SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE wait_event_type = 'Lock'";
  const [rows] = await sequelize.query(sql);
  return (rows as { waiting: number }[])[0]?.waiting;
};

/** Holds the record until every request waits for it, so they really meet. */
const sendTogether = async <R>(id: string, requests: (() => PromiseLike<R>)[]) => {
  const lock = await sequelize.transaction();
  await sequelize.query("SELECT 1 FROM test_notes WHERE id = $1 FOR UPDATE", {
    bind: [id],
    transaction: lock,
  });
  const answers = Promise.all(requests.map((send) => Promise.resolve(send())));
  await expect.poll(countWaiting, { timeout: 5000 }).toBe(requests.length);
  await lock.commit();
  return answers;
};

/** The in-memory database has one connection. CI repeats all API tests on a real server, and then these run too. */
describe.runIf(process.env.TEST_DATABASE_URL)("requests at the same moment", () => {
  useNotes();
  const addNote = async () =>
    (await alice.post("/test-notes").send({ title: "One", pages: 1 })).body.data.id as string;
  const auditOf = async (id: string, event: string) => {
    const filter = { entity_id: { eq: id }, event: { eq: event } };
    return (await admin.list("/audit-logs", { filter })).body.data as { changed: string[] }[];
  };

  it("delete a record once, with one entry in the log", async () => {
    const id = await addNote();
    await admin.get("/me");
    const remove = () => alice.delete(`/test-notes/${id}`);
    const answers = await sendTogether(id, [remove, remove, remove]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 404, 404]);
    expect(await auditOf(id, "test_note.deleted")).toHaveLength(1);
  });

  it("change a record without losing either change", async () => {
    const id = await addNote();
    const change = (body: object) => () => alice.patch(`/test-notes/${id}`).send(body);
    const answers = await sendTogether(id, [change({ title: "Two" }), change({ pages: 2 })]);
    expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
    expect((await alice.get(`/test-notes/${id}`)).body.data).toMatchObject({ title: "Two", pages: 2 });
    const changes = (await auditOf(id, "test_note.updated")).map((entry) => entry.changed).sort();
    expect(changes).toEqual([["pages"], ["title"]]);
  });

  it("add to a record and then change it, without waiting for each other for ever", async () => {
    const parentId = await addNote();
    let added = 0;
    const addAndChange = (pages: number) =>
      noteRepository.runInTransaction(async () => {
        await noteRepository.create({ title: "Child", parent_id: parentId });
        added += 1;
        await expect.poll(() => added).toBe(2);
        return noteRepository.update(parentId, { pages });
      });
    const results = await requestContext.run({ actor: { role: UserRoleEnum.ADMIN } as never }, () =>
      Promise.all([addAndChange(10), addAndChange(20)]),
    );
    expect(results.map(({ changed }) => changed)).toEqual([["pages"], ["pages"]]);
    expect((await admin.list("/test-notes", { q: "child" })).body.meta.total).toBe(2);
  });

  it("cannot be held up for ever by one slow query", async () => {
    const [setting] = await sequelize.query("SHOW statement_timeout");
    expect(setting).toEqual({ statement_timeout: "10s" });
  });
});
