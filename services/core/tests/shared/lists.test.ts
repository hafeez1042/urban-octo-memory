import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { signInAs } from "../helpers/client";
import { type INote, Note, useNotes } from "../helpers/notes";
import { recordStatements } from "../helpers/statements";

useNotes();
const alice = signInAs("alice");
const admin = signInAs("root", UserRoleEnum.ADMIN);

const titles = async (query: Record<string, unknown>) => {
  const response = await admin.list("/test-notes", query);
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  return response.body.data.map((note: INote) => note.title);
};
const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 12, minute));

describe("filters", () => {
  const parentId = randomUUID();

  beforeEach(async () => {
    await Note.bulkCreate([
      {
        id: parentId,
        title: "Alpha",
        pages: 1,
        price: "10.50",
        is_public: true,
        due_on: "2026-01-01",
        created_at: at(1),
      },
      {
        title: "beta",
        pages: 2,
        price: "20.00",
        due_on: "2026-02-01",
        parent_id: parentId,
        created_at: at(2),
      },
      { title: "Gamma 100%", pages: 3, price: null, due_on: null, created_at: at(3) },
    ]);
  });

  it.each([
    ["eq", { title: { eq: "beta" } }, ["beta"]],
    ["eq null", { price: { eq: null } }, ["Gamma 100%"]],
    ["neq", { title: { neq: "beta" } }, ["Alpha", "Gamma 100%"]],
    ["neq null", { due_on: { neq: null } }, ["Alpha", "beta"]],
    ["lt", { pages: { lt: 2 } }, ["Alpha"]],
    ["lte", { pages: { lte: 2 } }, ["Alpha", "beta"]],
    ["gt", { price: { gt: 10.5 } }, ["beta"]],
    ["gte, exact amount as text", { price: { gte: "10.50" } }, ["Alpha", "beta"]],
    ["in", { pages: { in: [1, 3, 9] } }, ["Alpha", "Gamma 100%"]],
    ["in nothing", { pages: { in: [] } }, []],
    ["nin", { title: { nin: ["Alpha", "beta"] } }, ["Gamma 100%"]],
    ["contains, any case", { title: { contains: "MM" } }, ["Gamma 100%"]],
    ["contains, wildcard as text", { title: { contains: "0%" } }, ["Gamma 100%"]],
    ["contains, wildcards nobody wrote", { title: { contains: "a%a", startsWith: "_" } }, []],
    ["startsWith", { title: { startsWith: "a" } }, ["Alpha"]],
    ["endsWith", { title: { endsWith: "A" } }, ["Alpha", "beta"]],
    ["boolean", { is_public: { eq: true } }, ["Alpha"]],
    ["uuid", { parent_id: { eq: parentId } }, ["beta"]],
    ["day", { due_on: { gte: "2026-01-15" } }, ["beta"]],
    ["moment, other time zone", { created_at: { gt: "2026-01-01T14:01:30+02:00" } }, ["beta", "Gamma 100%"]],
    ["range", { pages: { gt: 1, lt: 3 } }, ["beta"]],
    [
      "two fields",
      { pages: { gte: 1 }, title: { contains: "a" }, is_public: { eq: false } },
      ["beta", "Gamma 100%"],
    ],
  ])("%s", async (_name, filter, expected) => {
    expect(await titles({ filter, orderBy: "created_at" })).toEqual(expected);
  });

  it.each([
    ["text for a number", { pages: { eq: "two" } }, "pages.eq"],
    ["number for a text", { title: { eq: 5 } }, "title.eq"],
    ["text for a boolean", { is_public: { eq: "yes" } }, "is_public.eq"],
    ["text for an id", { parent_id: { in: ["1"] } }, "parent_id.in"],
    ["half a date", { created_at: { gte: "yesterday" } }, "created_at.gte"],
    ["a moment without its time zone", { created_at: { gte: "2026-01-01T12:00:00" } }, "created_at.gte"],
    ["text search in a number", { pages: { contains: "1" } }, "pages.contains"],
    ["no value in a list", { pages: { in: [null] } }, "pages.in.0"],
    ["a column with a list in it", { tags: { eq: "x" } }, "tags.eq"],
  ])("refuses %s and names the field", async (_name, filter, field) => {
    const response = await admin.list("/test-notes", { filter });
    expect(response.status).toBe(422);
    expect(Object.keys(response.body.validationErrors)).toEqual([`query.filter.${field}`]);
  });

  it("refuses a computed column, which SQL does not know", async () => {
    expect((await admin.list("/test-notes", { filter: { shout: { eq: "x" } } })).status).toBe(422);
    expect((await admin.list("/test-notes", { orderBy: "shout" })).status).toBe(422);
  });

  it("gives what changed since a moment", async () => {
    const moment = new Date("2100-01-01T00:00:00Z");
    await Note.bulkCreate([
      { title: "just before", updated_at: new Date(moment.getTime() - 1) },
      { title: "at that moment", updated_at: moment },
    ]);
    expect(await titles({ updatedSince: moment.toISOString() })).toEqual(["at that moment"]);
    expect((await admin.list("/test-notes", { updatedSince: "2026-01-01" })).status).toBe(422);
  });
});

describe("offset pages", () => {
  beforeEach(async () => {
    const make = (title: string, minute: number) => ({ title, pages: 1, created_at: at(minute) });
    await Note.bulkCreate([make("b", 1), make("a", 2), make("c", 3), make("d", 3)]);
  });

  it("shows the newest first, unless asked otherwise", async () => {
    expect((await titles({})).slice(2)).toEqual(["a", "b"]);
    expect((await titles({ order: "asc" })).slice(0, 2)).toEqual(["b", "a"]);
    expect(await titles({ orderBy: "title" })).toEqual(["a", "b", "c", "d"]);
    expect(await titles({ orderBy: "title", order: "dsc" })).toEqual(["d", "c", "b", "a"]);
  });

  it("shows every row exactly once when all of them sort the same", async () => {
    const seen: string[] = [];
    const statements = await recordStatements(async () => {
      for (const skip of [0, 1, 2, 3]) seen.push(...(await titles({ orderBy: "pages", limit: 1, skip })));
    });
    expect(seen.sort()).toEqual(["a", "b", "c", "d"]);
    // Four rows come in the same order by luck. Many do not, unless the database is told how to break a tie.
    const pages = statements.filter((sql) => /FROM "test_notes".* ORDER BY/.test(sql));
    expect(pages).toHaveLength(4);
    for (const sql of pages) expect(sql).toMatch(/ORDER BY "TestNote"\."pages" ASC, "TestNote"\."id" ASC/);
  });

  it("counts what the filter found, not what the page shows", async () => {
    const response = await admin.list("/test-notes", {
      filter: { title: { in: ["a", "b", "c"] } },
      limit: 1,
      skip: 2,
    });
    expect(response.body.data).toHaveLength(1);
    expect(response.body.meta).toEqual({ total: 3, limit: 1, skip: 2 });
  });

  it("refuses a cursor", async () => {
    expect((await admin.list("/test-notes", { cursor: "abc" })).status).toBe(422);
  });

  it("holds 200 rows at most", async () => {
    expect((await admin.list("/test-notes", { limit: 200 })).status).toBe(200);
    for (const limit of [201, 0, -1, 1.5, "10"])
      expect((await admin.list("/test-notes", { limit })).status, String(limit)).toBe(422);
  });
});

describe("cursor pages", () => {
  const walk = async (client: typeof alice, query: Record<string, unknown>) => {
    const pages: string[][] = [];
    let cursor: string | null | undefined;
    do {
      const { body, status } = await client.list("/test-note-feed", {
        ...query,
        cursor: cursor ?? undefined,
      });
      expect(status, JSON.stringify(body)).toBe(200);
      expect(body.meta.total).toBeUndefined();
      pages.push(body.data.map((note: INote) => note.title));
      cursor = body.meta.nextCursor;
    } while (cursor && pages.length < 20);
    return pages;
  };

  it("walks rows of the same moment without losing or repeating one", async () => {
    await Note.bulkCreate(
      Array.from({ length: 7 }, (_, index) => ({ title: `n${index}`, created_at: at(1) })),
    );
    const pages = await walk(admin, { limit: 2 });
    expect(pages.map((page) => page.length)).toEqual([2, 2, 2, 1]);
    expect(pages.flat().sort()).toEqual(["n0", "n1", "n2", "n3", "n4", "n5", "n6"]);
  });

  it("ends without a cursor when the last page is exactly full", async () => {
    await Note.bulkCreate([1, 2, 3, 4].map((minute) => ({ title: `n${minute}`, created_at: at(minute) })));
    expect(await walk(admin, { limit: 2 })).toEqual([
      ["n4", "n3"],
      ["n2", "n1"],
    ]);
  });

  it("keeps the filter, the search and the scope on every page", async () => {
    await alice.post("/test-notes").send({ title: "hers" });
    const [owner] = (await alice.get("/test-notes")).body.data as INote[];
    const make = (title: string, minute: number, created_by: string | null) => ({
      title,
      created_by,
      is_public: minute % 2 === 0,
      created_at: at(minute),
    });
    await Note.bulkCreate([
      ...[2, 4, 6, 8].map((minute) => make(`note ${minute}`, minute, owner?.created_by ?? null)),
      ...[2, 4, 6].map((minute) => make(`note of nobody ${minute}`, minute, null)),
      make("note 3", 3, owner?.created_by ?? null),
      make("other", 10, owner?.created_by ?? null),
    ]);
    const query = { limit: 1, q: "NOTE", filter: { is_public: { eq: true } } };
    expect(await walk(alice, query)).toEqual([["note 8"], ["note 6"], ["note 4"], ["note 2"]]);
  });

  it.each([
    [{ skip: 5 }, 422],
    [{ orderBy: "title" }, 422],
    [{ order: "asc" }, 422],
    [{ cursor: "!!" }, 400],
    [{ cursor: Buffer.from('["2026-01-01T00:00:00Z","x"]').toString("base64url") }, 400],
  ])("refuses %j before the database sees it", async (query, status) => {
    const statements = await recordStatements(async () => {
      expect((await admin.list("/test-note-feed", query)).status).toBe(status);
    });
    expect(statements.filter((sql) => sql.includes("test_notes"))).toEqual([]);
  });
});
