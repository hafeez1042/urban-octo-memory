import { describe, expect, it } from "vitest";
import { requestContext } from "@repo/backend/lib/context/requestContext";
import { isSameNumber } from "@repo/backend/lib/utils/sequelize/exactNumber";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { MISSING_ID, signInAs } from "../helpers/client";
import { type INote, Note, noteRepository, noteService, useNotes } from "../helpers/notes";
import { recordStatements } from "../helpers/statements";

useNotes();
const alice = signInAs("alice");
const bob = signInAs("bob");
const admin = signInAs("root", UserRoleEnum.ADMIN);

const create = async (client: typeof alice, body: object): Promise<INote> =>
  (await client.post("/test-notes").send(body)).body.data;
const idOf = async (client: typeof alice) => (await client.get("/me")).body.data.id as string;

describe("writing", () => {
  it("saves what the contract made of the input", async () => {
    const note = await create(alice, { title: "  Tea \n" });
    expect(note.title).toBe("Tea");
    const { data } = (await alice.patch(`/test-notes/${note.id}`).send({ title: " Coffee " })).body;
    expect(data.title).toBe("Coffee");
  });

  it("stamps who created and who last changed a record", async () => {
    const note = await create(alice, { title: "Hers" });
    const [aliceId, adminId] = [await idOf(alice), await idOf(admin)];
    expect(note).toMatchObject({ created_by: aliceId, updated_by: aliceId });

    const { data } = (await admin.patch(`/test-notes/${note.id}`).send({ title: "Corrected" })).body;
    expect(data).toMatchObject({ created_by: aliceId, updated_by: adminId, title: "Corrected" });
    expect(Date.parse(data.updated_at)).toBeGreaterThanOrEqual(Date.parse(String(note.updated_at)));
    expect((await alice.get(`/test-notes/${note.id}`)).body.data).toEqual(data);
  });

  it("ignores system fields, even from our own code", async () => {
    const forged = {
      id: MISSING_ID,
      created_by: MISSING_ID,
      deleted_at: new Date(),
      created_at: new Date(0),
    };
    const note = await noteService.create({ title: "x", ...forged });
    expect(note.id).not.toBe(MISSING_ID);
    expect(note).toMatchObject({ created_by: null, deleted_at: null });
    expect(note.created_at.getFullYear()).toBeGreaterThan(1970);

    const saved = await noteRepository.create({ title: "y" });
    await requestContext.run({ actor: { role: UserRoleEnum.ADMIN } as never }, async () => {
      const { item, changed } = await noteRepository.update(saved.id, { ...forged, title: "z" });
      expect(changed).toEqual(["title"]);
      expect(item).toMatchObject({
        id: saved.id,
        title: "z",
        deleted_at: null,
        created_at: saved.created_at,
      });
    });
  });

  it("reports only the fields that got another value", async () => {
    const note = await create(alice, { title: "Same", pages: 3, due_on: "2026-01-01", tags: ["a"] });
    const before = await Note.findByPk(note.id, { raw: true });
    const same = { title: "Same", pages: 3, due_on: "2026-01-01", tags: ["a"], parent_id: undefined };

    await requestContext.run({ actor: { role: UserRoleEnum.ADMIN } as never }, async () => {
      expect((await noteRepository.update(note.id, same)).changed).toEqual([]);
      expect(await Note.findByPk(note.id, { raw: true })).toEqual(before);
      const change = { ...same, pages: null, tags: ["a", "b"] };
      const { item, changed } = await noteRepository.update(note.id, change);
      expect(changed.sort()).toEqual(["pages", "tags"]);
      expect(await noteRepository.getById(note.id)).toEqual(item);
      expect(item).toMatchObject({ title: "Same", pages: null, tags: ["a", "b"], due_on: "2026-01-01" });
    });
  });

  it("takes 10.5 and 10.50 for the same amount, and answers with what was stored", async () => {
    const note = await create(alice, { title: "Tea", price: 10.5 });
    expect(note.price).toBe("10.50");
    const save = async (price: number | null) => {
      const { data } = (await alice.patch(`/test-notes/${note.id}`).send({ price })).body;
      expect((await alice.get(`/test-notes/${note.id}`)).body.data).toEqual(data);
      return data as INote;
    };
    expect(await save(10.5)).toEqual(note);
    expect((await save(10.555)).price).toBe("10.56");
    expect((await save(null)).price).toBeNull();
    expect((await save(0)).price).toBe("0.00");
    const { data } = (await admin.list("/audit-logs", { filter: { event: { eq: "test_note.updated" } } }))
      .body;
    expect(data).toHaveLength(3);
  });

  it.each([
    ["10.50", 10.5, true],
    ["10.00", 10, true],
    ["100", 100, true],
    ["100", 1, false],
    ["0.10", "0.1", true],
    ["-1.0", "1.0", false],
    ["0", null, false],
    [null, 0, false],
    // The same as JavaScript numbers, but not the same amount.
    ["12345678901234567.89", "12345678901234567.90", false],
    ["9007199254740993", "9007199254740992", false],
  ])("compares the amounts %j and %j exactly", (stored, given, isSame) => {
    expect(isSameNumber(stored, given)).toBe(isSame);
  });

  it("adds many records with one insert, each with its author", async () => {
    const actor = { id: await idOf(alice), role: UserRoleEnum.MEMBER } as never;
    const statements = await recordStatements(() =>
      requestContext.run({ actor }, () =>
        noteService.bulkCreate([{ title: "one" }, { title: "two" }, { title: "three" }]),
      ),
    );
    expect((await alice.get("/test-notes")).body.meta.total).toBe(3);
    expect(statements.filter((sql) => sql.includes('INSERT INTO "test_notes"'))).toHaveLength(1);
    const { data } = (await admin.list("/audit-logs", { filter: { event: { eq: "test_note.created" } } }))
      .body;
    expect(data).toHaveLength(3);
  });

  it("answers 409 when another record still points to something that is gone", async () => {
    const response = await alice.post("/test-notes").send({ title: "Lost", parent_id: MISSING_ID });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe("conflict");
    expect(JSON.stringify(response.body)).not.toMatch(/constraint|test_notes/);
  });
});

describe("reading", () => {
  it("adds related records only when asked", async () => {
    const parent = await create(alice, { title: "Parent" });
    await create(alice, { title: "Child", parent_id: parent.id });
    const [plain] = (await alice.list("/test-notes", { q: "child" })).body.data;
    const [expanded] = (await alice.list("/test-notes", { q: "child", expand: true })).body.data;
    expect(plain.parent).toBeUndefined();
    expect(expanded.parent).toMatchObject({ id: parent.id, title: "Parent" });
  });

  it("never adds a related record the person may not see, or one that was deleted", async () => {
    const hers = await create(alice, { title: "Secret of Alice" });
    await create(bob, { title: "Child", parent_id: hers.id });
    const readAs = async (client: typeof alice, path = "/test-notes") =>
      (await client.list(path, { q: "child", expand: true })).body;

    expect(await readAs(bob)).toMatchObject({ data: [{ title: "Child", parent: null }], meta: { total: 1 } });
    expect((await readAs(bob, "/test-note-feed")).data).toMatchObject([{ title: "Child", parent: null }]);
    expect((await readAs(admin)).data).toMatchObject([{ parent: { title: "Secret of Alice" } }]);

    await alice.delete(`/test-notes/${hers.id}`);
    expect((await readAs(admin)).data).toMatchObject([{ title: "Child", parent: null }]);
  });

  it("treats a deleted record as missing on every verb, and shows it only on request", async () => {
    const note = await create(alice, { title: "Gone" });
    expect((await alice.delete(`/test-notes/${note.id}`)).status).toBe(200);
    const responses = [
      await alice.get(`/test-notes/${note.id}`),
      await alice.patch(`/test-notes/${note.id}`).send({ title: "Back" }),
      await alice.delete(`/test-notes/${note.id}`),
    ];
    expect(responses.map((response) => response.status)).toEqual([404, 404, 404]);
    expect((await alice.get("/test-notes")).body.meta.total).toBe(0);
    expect((await alice.list("/test-notes", { deleted: true })).body.meta.total).toBe(1);
    expect((await bob.list("/test-notes", { deleted: true })).body.meta.total).toBe(0);
  });
});

describe("locks", () => {
  it("locks the row before changing or deleting it, but never while reading", async () => {
    const note = await create(alice, { title: "Locked" });
    const locksDuring = async (work: () => PromiseLike<unknown>) =>
      (await recordStatements(work)).filter((sql) => /FROM "test_notes".* FOR NO KEY UPDATE;?$/.test(sql))
        .length;
    expect(await locksDuring(() => alice.get(`/test-notes/${note.id}`))).toBe(0);
    expect(await locksDuring(() => alice.get("/test-notes"))).toBe(0);
    expect(await locksDuring(() => alice.patch(`/test-notes/${note.id}`).send({ title: "New" }))).toBe(1);
    expect(await locksDuring(() => alice.delete(`/test-notes/${note.id}`))).toBe(1);
  });
});
