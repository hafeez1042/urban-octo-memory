import request from "supertest";
import { ConnectionAcquireTimeoutError, ConnectionRefusedError } from "sequelize";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError } from "@repo/backend/lib/errors/AppError";
import { translateError } from "@repo/backend/lib/errors/translateError";
import { validate } from "@repo/backend/lib/middleware/validate.middleware";
import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { sequelize } from "../../src/config/database";
import { routes } from "../../src/routes";
import { app, MISSING_ID, signInAs } from "../helpers/client";
import { useLogs } from "../helpers/logs";
import { useNotes } from "../helpers/notes";

useNotes();
const logs = useLogs();
const alice = signInAs("alice");

let failure: unknown;
routes.get("/test-failure", () => {
  throw failure;
});
routes.get("/test-late-failure", (_req, res) => {
  res.write("half of the answer");
  throw new Error("too late");
});
const nested = z.object({ address: z.object({ zip: z.string() }).strict() }).strict();
routes.post("/test-nested", validate({ body: nested }), (_req, res) => void res.json({}));

const failWith = (error: unknown) => {
  failure = error;
  return alice.get("/test-failure");
};

const breakDatabase = () => {
  const refused = new ConnectionRefusedError(new Error("connect ECONNREFUSED postgres://app:hunter2@db"));
  vi.spyOn(sequelize.connectionManager, "getConnection").mockRejectedValue(refused);
};
afterEach(() => void vi.restoreAllMocks());

describe("an unexpected error", () => {
  it("tells the client nothing but the request id, and the log everything", async () => {
    failure = new Error("secret detail", { cause: new Error("the real reason") });
    const response = await alice.get("/test-failure?q=private");
    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({ success: false, code: "internal_error" });
    expect(JSON.stringify(response.body)).not.toMatch(/secret|reason|\.ts/);

    const entry = logs.entries().find((line) => line.level === "error");
    expect(entry).toMatchObject({ message: "Request failed", method: "GET", path: "/api/v1/test-failure" });
    expect(entry?.requestId).toBe(response.body.requestId);
    expect(logs.text()).not.toContain("private");
    expect(entry?.error).toMatch(/secret detail[^]*errors\.test\.ts[^]*Caused by: Error: the real reason/);
  });

  it("is not taken for the client's mistake when another service refused us", async () => {
    const refused = Object.assign(new Error("Unauthorized"), { status: 401 });
    expect((await failWith(refused)).status).toBe(500);
  });

  it("after the answer began ends the connection, and the API goes on", async () => {
    await expect(alice.get("/test-late-failure")).rejects.toThrow(/aborted|hang up/);
    expect((await alice.get("/me")).status).toBe(200);
  });

  it.each([undefined, null, "text", 42])("is answered even when the code throws %j", async (value) => {
    expect((await failWith(value ?? new Error("nothing"))).status).toBe(500);
    expect(translateError(value)).toBeNull();
  });
});

describe("the database", () => {
  it("being down gives 503, while the process still counts as alive", async () => {
    await alice.get("/me");
    breakDatabase();
    const get = (path: string) => request(app).get(`/api/v1${path}`);
    expect((await get("/health")).status).toBe(200);
    const ready = await get("/health/ready");
    expect(ready.status).toBe(503);
    expect(ready.body.code).toBe("service_unavailable");
    expect((await alice.get("/me")).status).toBe(503);

    expect(logs.text()).toContain("ECONNREFUSED");
    expect(logs.text()).not.toContain("hunter2");
  });

  it.each([
    ["cancels a slow query", "57014", 503],
    ["shuts down", "57P01", 503],
    ["loses the connection", "08006", 503],
    ["ends a deadlock", "40P01", 503],
    ["finds a text too long", "22001", 400],
    ["finds a number too big", "22003", 400],
    ["does not know the column", "42703", 500],
  ])("%s", async (_name, code, status) => {
    const error = Object.assign(new Error("driver text"), {
      name: "SequelizeDatabaseError",
      original: { code },
    });
    const response = await failWith(error);
    expect(response.status).toBe(status);
    expect(JSON.stringify(response.body)).not.toContain("driver text");
    expect(logs.text()).toContain("driver text");
  });

  it("having no free connection gives 503", async () => {
    expect((await failWith(new ConnectionAcquireTimeoutError(new Error("busy")))).status).toBe(503);
  });

  it("really refuses a character it cannot store", async () => {
    const response = await alice.post("/test-notes").send({ title: "x", tags: ["a\u0000b"] });
    expect(response.status).toBe(400);
  });

  it("really refuses a date that does not exist", async () => {
    const filter = { created_at: { gte: "0000-01-01T00:00:00Z" } };
    expect((await alice.list("/test-notes", { filter })).status).toBe(400);
  });
});

describe("a bad request", () => {
  it("with a broken address is answered with 400", async () => {
    expect((await alice.get("/test-notes/%E0%A4%A")).status).toBe(400);
  });

  it("with an id that is no id is refused before the database sees it", async () => {
    const response = await alice.get("/test-notes/1");
    expect(response.status).toBe(422);
    expect(response.body.validationErrors).toHaveProperty("id");
  });

  it("reports the address, the body and every field inside it together", async () => {
    const response = await alice.patch("/test-notes/1").send({ title: "", tags: ["a", 5] });
    expect(Object.keys(response.body.validationErrors).sort()).toEqual(["id", "tags.1", "title"]);
    expect(response.body.validationErrors.title).toEqual(["Enter a title"]);

    const inside = await alice.post("/test-nested").send({ address: { zip: 5, street: "x" } });
    expect(Object.keys(inside.body.validationErrors).sort()).toEqual(["address.street", "address.zip"]);
  });

  it.each(["{", "[]", "5", "null"])("with the list query %s is refused", async (query) => {
    const response = await alice.get("/test-notes").query({ query });
    expect([400, 422]).toContain(response.status);
  });

  it("with two list queries is refused", async () => {
    expect((await alice.get("/test-notes?query={}&query={}")).status).toBe(400);
  });

  it("names every unknown field once, however many there are", async () => {
    const body = Object.fromEntries(Array.from({ length: 1000 }, (_, index) => [`field_${index}`, 1]));
    const response = await alice.post("/test-notes").send({ title: "x", ...body });
    expect(response.status).toBe(422);
    expect(Object.keys(response.body.validationErrors)).toHaveLength(1000);
    expect(response.body.validationErrors.field_7).toEqual(["Unknown field"]);
    expect(JSON.stringify(response.body).length).toBeLessThan(200_000);
  });

  it.each(["constructor", "__proto__", "toString"])(
    "with a field named %s is refused like any other",
    async (name) => {
      const response = await alice
        .post("/test-notes")
        .set("Content-Type", "application/json")
        .send(`{"title":"x","${name}":{"polluted":true}}`);
      expect(response.status).toBe(422);
      expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    },
  );

  it("does not write its body into the log", async () => {
    const send = (body: string) =>
      alice.post("/test-notes").set("Content-Type", "application/json").send(body);
    expect((await send('{"iban": DE89')).status).toBe(400);
    expect((await send('{"iban": "DE89"}')).status).toBe(422);
    expect(logs.text()).not.toMatch(/DE89|iban/);
  });

  it("to an address that does not exist gives 404 in the same shape", async () => {
    const response = await request(app).get("/nothing/here");
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ success: false, code: "not_found" });
  });
});

describe("our own errors", () => {
  it("keep their message and details", async () => {
    const error = new AppError(ApiErrorCodeEnum.CONFLICT, "Already paid", { details: ["Invoice 7"] });
    const response = await failWith(error);
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ message: "Already paid", errors: ["Invoice 7"] });
    const warnings = logs.entries().filter((entry) => entry.level !== "info");
    expect(warnings).toEqual([
      expect.objectContaining({ level: "warn", message: "request", status: 409, code: "conflict" }),
    ]);
  });

  it("leave a record that is not there as 404", async () => {
    expect((await alice.get(`/test-notes/${MISSING_ID}`)).body.code).toBe("not_found");
  });
});
