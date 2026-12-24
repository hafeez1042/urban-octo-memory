import { describe, expect, it } from "vitest";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { sequelize } from "../../src/config/database";
import { signInAs } from "../helpers/client";
import { useNotes } from "../helpers/notes";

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
    (await alice.post("/notes").send({ title: "One", pages: 1 })).body.data.id as string;
  const auditOf = async (id: string, event: string) => {
    const filter = { entity_id: { eq: id }, event: { eq: event } };
    return (await admin.list("/audit-logs", { filter })).body.data as { changed: string[] }[];
  };

  it("delete a record once, with one entry in the log", async () => {
    const id = await addNote();
    await admin.get("/me");
    const remove = () => alice.delete(`/notes/${id}`);
    const answers = await sendTogether(id, [remove, remove, remove]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 404, 404]);
    expect(await auditOf(id, "note.deleted")).toHaveLength(1);
  });

  it("change a record without losing either change", async () => {
    const id = await addNote();
    const change = (body: object) => () => alice.patch(`/notes/${id}`).send(body);
    const answers = await sendTogether(id, [change({ title: "Two" }), change({ pages: 2 })]);
    expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
    expect((await alice.get(`/notes/${id}`)).body.data).toMatchObject({ title: "Two", pages: 2 });
    const changes = (await auditOf(id, "note.updated")).map((entry) => entry.changed).sort();
    expect(changes).toEqual([["pages"], ["title"]]);
  });

  it("cannot be held up for ever by one slow query", async () => {
    const [setting] = await sequelize.query("SHOW statement_timeout");
    expect(setting).toEqual({ statement_timeout: "10s" });
  });
});
