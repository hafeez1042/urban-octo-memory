import request from "supertest";
import { describe, expect, it } from "vitest";
import { DevTokenVerifier } from "@repo/backend/lib/auth/DevTokenVerifier";
import { PermissionEnum, UserRoleEnum } from "@repo/types/lib/schema/user";
import { AuditLog } from "../../src/models/auditLog.model";
import { User } from "../../src/models/user.model";
import { routes } from "../../src/routes";
import { app, devToken, signInAs } from "../helpers/client";
import { useLogs } from "../helpers/logs";
import { recordStatements } from "../helpers/statements";

const logs = useLogs();

describe("sign-in is required", () => {
  it.each(["", "Bearer", "Bearer nope", "Basic abc", "Bearer e30", "Bearer a b"])(
    "refuses %j",
    async (header) => {
      const response = await request(app).get("/api/v1/me").set("Authorization", header);
      expect(response.status).toBe(401);
      expect(response.body.data).toBeUndefined();
    },
  );

  it("keeps health probes as the only routes above authentication", () => {
    const stack = routes.stack as { route?: { path: string } }[];
    const firstGuard = stack.findIndex((layer) => !layer.route);
    expect(stack.slice(0, firstGuard).map((layer) => layer.route?.path)).toEqual([
      "/health",
      "/health/ready",
    ]);
  });

  it("looks at the token before it reads the body", async () => {
    const response = await request(app)
      .post("/api/v1/me")
      .set("Content-Type", "application/json")
      .send(`{"broken": "${"x".repeat(200_000)}`);
    expect(response.status).toBe(401);
  });
});

describe("accounts", () => {
  const roleOf = async (role: string) => (await signInAs("alice", role).get("/me")).body.data.role;

  it("locks a disabled user out on the next request and leaves their data alone", async () => {
    const alice = signInAs("alice");
    const { id } = (await alice.get("/me")).body.data;
    await User.update({ is_active: false }, { where: { id } });

    const response = await signInAs("alice", UserRoleEnum.ADMIN).get("/me");
    expect(response.status).toBe(403);
    expect(response.body.data).toBeUndefined();
    expect((await User.findByPk(id))?.get("role")).toBe(UserRoleEnum.MEMBER);
    expect(logs.entries()).toContainEqual(
      expect.objectContaining({ message: "Disabled user refused", userId: id }),
    );
  });

  it("does not bring a removed user back", async () => {
    const alice = signInAs("alice");
    await alice.get("/me");
    await User.destroy({ where: { external_id: "alice" } });
    expect((await alice.get("/me")).status).toBe(403);
    expect(await User.count({ paranoid: false })).toBe(1);
  });

  it("takes the role from the token, at once when it is lowered", async () => {
    expect(await roleOf("Admin")).toBe(UserRoleEnum.ADMIN);
    expect(await roleOf(UserRoleEnum.MEMBER)).toBe(UserRoleEnum.MEMBER);
    expect((await signInAs("alice", UserRoleEnum.MEMBER).get("/audit-logs")).status).toBe(403);

    const changes = await AuditLog.findAll({ where: { event: "user.updated" }, raw: true });
    expect(changes).toMatchObject([{ changed: ["role"] }]);
  });

  it("gives an unknown role the least access", async () => {
    const { role, permissions } = (await signInAs("eve", "superuser").get("/me")).body.data;
    expect(role).toBe(UserRoleEnum.VIEWER);
    expect(permissions).not.toContain(PermissionEnum.AUDIT_LOG_READ);
  });

  it("uses the highest of several roles", async () => {
    const principal = {
      externalId: "x",
      email: "x@example.com",
      name: "X",
      roles: ["viewer", "ADMIN", "member"],
    };
    const token = Buffer.from(JSON.stringify(principal)).toString("base64url");
    const response = await request(app).get("/api/v1/me").set("Authorization", `Bearer ${token}`);
    expect(response.body.data.role).toBe(UserRoleEnum.ADMIN);
  });

  it("asks the database one question per request, and writes only when something changed", async () => {
    const alice = signInAs("alice");
    await alice.get("/me");
    const statements = await recordStatements(() => alice.get("/me"));
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatch(/SELECT .* FROM "users"(?!.*FOR UPDATE)/);
    expect(await AuditLog.count()).toBe(1);
  });

  it("creates one user for parallel first requests", async () => {
    const send = () =>
      request(app)
        .get("/api/v1/me")
        .set("Authorization", `Bearer ${devToken("new", "member")}`);
    const responses = await Promise.all([send(), send(), send()]);
    expect(responses.map((response) => response.status)).toEqual([200, 200, 200]);
    expect(await User.count()).toBe(1);
  });
});

describe("development sign-in", () => {
  it("cannot be built in production", () => {
    expect(() => new DevTokenVerifier(true)).toThrow();
  });
});
