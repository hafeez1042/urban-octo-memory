import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { DevTokenVerifier } from "@repo/backend/lib/auth/DevTokenVerifier";
import { EntraTokenVerifier } from "@repo/backend/lib/auth/EntraTokenVerifier";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { parseEnv } from "../../src/config/env";
import { User } from "../../src/models/user.model";
import { routes } from "../../src/routes";
import { app, devToken, signInAs } from "../helpers/client";

const TENANT = "11111111-1111-4111-8111-111111111111";
const ISSUER = `https://login.microsoftonline.com/${TENANT}/v2.0`;
const AUDIENCE = "api://app";

describe("sign-in is required", () => {
  it.each(["/me", "/example-tasks", "/audit-logs"])("%s refuses anonymous calls", async (path) => {
    const response = await request(app).get(`/api/v1${path}`);
    expect(response.status).toBe(401);
    expect(response.body.data).toBeUndefined();
  });

  it.each(["Bearer", "Bearer nope", "Basic abc", "Bearer e30"])("refuses %s", async (header) => {
    const response = await request(app).get("/api/v1/me").set("Authorization", header);
    expect(response.status).toBe(401);
  });

  it("keeps health probes as the only routes above authentication", () => {
    const stack = routes.stack as { route?: { path: string } }[];
    const firstGuard = stack.findIndex((layer) => !layer.route);
    expect(stack.slice(0, firstGuard).map((layer) => layer.route?.path)).toEqual([
      "/health",
      "/health/ready",
    ]);
  });
});

describe("accounts", () => {
  it("locks a disabled user out on the next request", async () => {
    const alice = signInAs("alice");
    expect((await alice.get("/me")).status).toBe(200);
    await User.update({ is_active: false }, { where: { external_id: "alice" } });
    expect((await alice.get("/me")).status).toBe(403);
  });

  it("does not bring a removed user back", async () => {
    const alice = signInAs("alice");
    await alice.get("/me");
    await User.destroy({ where: { external_id: "alice" } });
    expect((await alice.get("/me")).status).toBe(403);
  });

  it("gives an unknown role the least access", async () => {
    const response = await signInAs("eve", "superuser").get("/me");
    expect(response.body.data.role).toBe(UserRoleEnum.VIEWER);
  });

  it("creates one user for parallel first requests", async () => {
    const send = () =>
      request(app).get("/api/v1/me").set("Authorization", `Bearer ${devToken("new", "member")}`);
    const responses = await Promise.all([send(), send(), send()]);
    expect(responses.map((response) => response.status)).toEqual([200, 200, 200]);
    expect(await User.count()).toBe(1);
  });
});

describe("dev sign-in cannot reach production", () => {
  const production = { NODE_ENV: "production", DATABASE_URL: "postgres://db/app" };

  it("is refused by the configuration and by the verifier", () => {
    expect(() => parseEnv({ ...production, AUTH_MODE: "dev" })).toThrow("AUTH_MODE");
    expect(() => new DevTokenVerifier(true)).toThrow();
  });

  it("defaults to Entra ID, which must be configured", () => {
    expect(() => parseEnv(production)).toThrow("ENTRA_TENANT_ID");
  });
});

describe("Entra ID tokens", () => {
  let keys: Awaited<ReturnType<typeof generateKeyPair>>;
  let verifier: EntraTokenVerifier;

  beforeAll(async () => {
    keys = await generateKeyPair("RS256");
    const jwk = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256" };
    verifier = new EntraTokenVerifier({
      tenantId: TENANT,
      audience: AUDIENCE,
      keys: createLocalJWKSet({ keys: [jwk] }),
    });
  });

  const sign = (change: { issuer?: string; audience?: string; expires?: string } = {}, key = keys.privateKey) =>
    new SignJWT({ oid: "user-1", preferred_username: "a@example.com", name: "A", roles: ["Admin"] })
      .setProtectedHeader({ alg: "RS256", kid: "k1" })
      .setIssuer(change.issuer ?? ISSUER)
      .setAudience(change.audience ?? AUDIENCE)
      .setExpirationTime(change.expires ?? "5m")
      .sign(key);

  it("accepts a valid token", async () => {
    await expect(verifier.verify(await sign())).resolves.toMatchObject({ externalId: "user-1", roles: ["Admin"] });
  });

  it("refuses an expired token", async () => {
    await expect(verifier.verify(await sign({ expires: "-5m" }))).rejects.toThrow();
  });

  it("refuses another issuer", async () => {
    await expect(verifier.verify(await sign({ issuer: "https://evil.example" }))).rejects.toThrow();
  });

  it("refuses another audience", async () => {
    await expect(verifier.verify(await sign({ audience: "api://other" }))).rejects.toThrow();
  });

  it("refuses a forged signature and an unsigned token", async () => {
    const other = await generateKeyPair("RS256");
    await expect(verifier.verify(await sign({}, other.privateKey))).rejects.toThrow();
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const unsigned = `${encode({ alg: "none" })}.${encode({ iss: ISSUER, aud: AUDIENCE, oid: "x", exp: 4e9 })}.`;
    await expect(verifier.verify(unsigned)).rejects.toThrow();
  });
});
