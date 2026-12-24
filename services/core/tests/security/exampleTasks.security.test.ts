import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { PermissionEnum, ROLE_PERMISSIONS, UserRoleEnum } from "@repo/types/lib/schema/user";
import { app, MISSING_ID, signInAs } from "../helpers/client";

const PATH = "/example-tasks";
const alice = signInAs("alice");
const bob = signInAs("bob");
const viewer = signInAs("vera", UserRoleEnum.VIEWER);
const admin = signInAs("root", UserRoleEnum.ADMIN);

let taskId: string;
beforeEach(async () => {
  taskId = (await alice.post(PATH).send({ title: "Alice's secret" })).body.data.id;
});

describe("sign-in", () => {
  it("refuses every route without a token and changes nothing", async () => {
    const url = `/api/v1${PATH}`;
    const responses = [
      await request(app).get(url),
      await request(app).get(`${url}/${taskId}`),
      await request(app).post(url).send({ title: "x" }),
      await request(app).patch(`${url}/${taskId}`).send({ title: "x" }),
      await request(app).delete(`${url}/${taskId}`),
    ];
    expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401, 401]);
    expect(JSON.stringify(responses.map((response) => response.body))).not.toContain("secret");

    const { data } = (await admin.get(PATH)).body;
    expect(data).toHaveLength(1);
    expect(data[0].title).toBe("Alice's secret");
  });
});

describe("role", () => {
  it("lets a viewer read but not write", async () => {
    expect((await viewer.get(PATH)).status).toBe(200);
    const writes = [
      await viewer.post(PATH).send({ title: "x" }),
      await viewer.patch(`${PATH}/${taskId}`).send({ title: "x" }),
      await viewer.delete(`${PATH}/${taskId}`),
    ];
    expect(writes.map((response) => response.status)).toEqual([403, 403, 403]);
  });

  it("asks for the permissions of this entity, not of another one", async () => {
    const { [UserRoleEnum.VIEWER]: original } = ROLE_PERMISSIONS;
    const others = Object.values(PermissionEnum).filter((name) => !name.startsWith("example_task."));
    ROLE_PERMISSIONS[UserRoleEnum.VIEWER] = others;
    try {
      const responses = [
        await viewer.get(PATH),
        await viewer.get(`${PATH}/${taskId}`),
        await viewer.post(PATH).send({ title: "x" }),
        await viewer.patch(`${PATH}/${taskId}`).send({ title: "x" }),
        await viewer.delete(`${PATH}/${taskId}`),
      ];
      expect(responses.map((response) => response.status)).toEqual([403, 403, 403, 403, 403]);
    } finally {
      ROLE_PERMISSIONS[UserRoleEnum.VIEWER] = original;
    }
  });
});

describe("scope", () => {
  it("shows a viewer nothing that belongs to someone else", async () => {
    expect((await viewer.get(PATH)).body.data).toEqual([]);
    expect((await viewer.get(`${PATH}/${taskId}`)).status).toBe(404);
  });

  it("hides another member's task from every single-record route", async () => {
    const responses = [
      await bob.get(`${PATH}/${taskId}`),
      await bob.patch(`${PATH}/${taskId}`).send({ title: "Stolen" }),
      await bob.delete(`${PATH}/${taskId}`),
    ];
    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(JSON.stringify(response.body)).not.toContain("secret");
    }
    expect((await alice.get(`${PATH}/${taskId}`)).body.data.title).toBe("Alice's secret");
  });

  it.each([
    {},
    { q: "secret" },
    { deleted: true },
    { expand: true },
    { orderBy: "created_by" },
    { updatedSince: "2000-01-01T00:00:00Z" },
    { filter: { title: { contains: "secret" } } },
    { filter: { created_by: { neq: MISSING_ID } } },
  ])("leaks neither rows nor totals through %j", async (query) => {
    const response = await bob.list(PATH, query);
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.meta.total).toBe(0);
  });

  it("lets an administrator see every task", async () => {
    expect((await admin.get(PATH)).body.data).toHaveLength(1);
  });
});

describe("input", () => {
  it("refuses an address that cannot exist, without asking the database", async () => {
    const path = `${PATH}/not-an-id`;
    for (const response of [
      await alice.get(path),
      await alice.patch(path).send({}),
      await alice.delete(path),
    ]) {
      expect(response.status).toBe(422);
      expect(Object.keys(response.body.validationErrors)).toEqual(["id"]);
    }
  });

  it.each(["id", "created_by", "updated_by", "deleted_by", "created_at", "deleted_at", "role"])(
    "refuses a client-supplied %s",
    async (field) => {
      const body = { title: "x", [field]: MISSING_ID };
      expect((await alice.post(PATH).send(body)).status).toBe(422);
      expect((await alice.patch(`${PATH}/${taskId}`).send(body)).status).toBe(422);
    },
  );

  it.each([
    { orderBy: "id; DROP TABLE users" },
    { orderBy: "password" },
    { filter: { nope: { eq: 1 } } },
    { filter: { title: { raw: "1=1" } } },
    { filter: { title: { eq: { val: "1" } } } },
    { limit: 100000 },
    { limit: -1 },
    { where: "1=1" },
  ])("refuses the query %j", async (query) => {
    expect((await alice.list(PATH, query)).status).toBe(422);
  });

  it("treats SQL in search as text", async () => {
    const response = await alice.list(PATH, { q: "' OR 1=1 --" });
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  it("refuses a badly typed filter value without exposing the database", async () => {
    const response = await alice.list(PATH, { filter: { id: { eq: "not-a-uuid" } } });
    expect(response.status).toBe(422);
    expect(JSON.stringify(response.body)).not.toMatch(/uuid|syntax|select/i);
  });

  it("refuses an oversized body", async () => {
    const response = await alice.post(PATH).send({ title: "x", description: "y".repeat(200_000) });
    expect(response.status).toBe(413);
  });

  it("replaces an unsafe request id", async () => {
    const response = await alice.get(PATH).set("X-Request-Id", "a b<script>");
    expect(response.headers["x-request-id"]).toMatch(/^[\w-]+$/);
  });
});
