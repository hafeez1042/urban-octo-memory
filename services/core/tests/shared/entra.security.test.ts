import { exportJWK, generateKeyPair, SignJWT } from "jose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Application } from "express";
import { devToken } from "../helpers/client";
import { useLogs } from "../helpers/logs";
import { startApp } from "../helpers/startApp";

const TENANT = "11111111-1111-4111-8111-111111111111";
const ISSUER = `https://login.microsoftonline.com/${TENANT}/v2.0`;
const AUDIENCE = "22222222-2222-4222-8222-222222222222";
const KEYS_URL = `https://login.microsoftonline.com/${TENANT}/discovery/v2.0/keys`;

type IKeyPair = Awaited<ReturnType<typeof generateKeyPair>>;
const PERSON = {
  oid: "user-1",
  scp: "access",
  preferred_username: "a@example.com",
  name: "Alice",
  roles: ["Member"],
};

const logs = useLogs();
let keys: IKeyPair;
let publicKeys: () => Response | Promise<Response>;
let app: Application;

/** The API exactly as it signs people in outside this computer; only Microsoft's key address is played. */
const restart = async () => {
  app = await startApp({ AUTH_MODE: "entra", ENTRA_TENANT_ID: TENANT, ENTRA_AUDIENCE: AUDIENCE });
};
const requestedUrls: string[] = [];

beforeAll(async () => {
  keys = await generateKeyPair("RS256");
  const key = { ...(await exportJWK(keys.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  publicKeys = () => Response.json({ keys: [key] });
  vi.stubGlobal("fetch", async (url: string | URL) => {
    requestedUrls.push(String(url));
    return publicKeys();
  });
  await restart();
});
beforeEach(() => void (requestedUrls.length = 0));
afterAll(() => void vi.unstubAllGlobals());

interface IChange {
  claims?: Record<string, unknown>;
  issuer?: string;
  audience?: string;
  expires?: number | string;
  header?: { alg?: string; kid?: string };
  signedBy?: IKeyPair;
}
const sign = ({
  claims,
  issuer = ISSUER,
  audience = AUDIENCE,
  expires = "5m",
  header,
  signedBy = keys,
}: IChange) => {
  const token = new SignJWT({ ...PERSON, ...claims })
    .setProtectedHeader({ alg: "RS256", kid: "k1", ...header })
    .setIssuer(issuer)
    .setAudience(audience);
  return (expires ? token.setExpirationTime(expires) : token).sign(signedBy.privateKey);
};
const signInWith = async (token: string | Promise<string>) =>
  request(app)
    .get("/api/v1/me")
    .set("Authorization", `Bearer ${await token}`);

describe("a Microsoft Entra ID token", () => {
  it("signs a person in with their name, address and role", async () => {
    const response = await signInWith(sign({}));
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ name: "Alice", email: "a@example.com", role: "member" });
  });

  it("may lack name and roles, or have a very long name", async () => {
    const without = (await signInWith(sign({ claims: { oid: "2", name: undefined, roles: undefined } }))).body
      .data;
    expect(without).toMatchObject({ name: "a@example.com", role: "viewer" });
    const long = await signInWith(sign({ claims: { oid: "3", name: "x".repeat(256) } }));
    expect(long.body.data.name).toHaveLength(200);
  });

  it.each<[string, IChange, string]>([
    ["has expired", { expires: "-2m" }, "ERR_JWT_EXPIRED"],
    ["never expires", { expires: 0 }, "exp"],
    ["is for another application", { audience: "33333333-3333-4333-8333-333333333333" }, "aud"],
    ["is from another tenant", { issuer: ISSUER.replace(/1{8}/, "99999999") }, "iss"],
    ["names no person", { claims: { oid: undefined } }, "oid"],
    ["belongs to a program, not a person", { claims: { scp: undefined, roles: ["Admin"] } }, "scp"],
    ["names an unknown key", { header: { kid: "k2" } }, "ERR_JWKS_NO_MATCHING_KEY"],
  ])("is refused when it %s, and the log says why", async (_name, change, reason) => {
    expect((await signInWith(sign(change))).status).toBe(401);
    const entry = logs.entries().find((line) => line.message === "Rejected credential");
    expect([entry?.reason, entry?.claim]).toContain(reason);
  });

  it("is refused when somebody else signed it, or nobody", async () => {
    expect((await signInWith(sign({ signedBy: await generateKeyPair("RS256") }))).status).toBe(401);
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const claims = { ...PERSON, iss: ISSUER, aud: AUDIENCE, exp: 4e9 };
    expect((await signInWith(`${encode({ alg: "none" })}.${encode(claims)}.`)).status).toBe(401);
  });

  it("is refused when it was signed in another way with a key we know", async () => {
    const other = await generateKeyPair("PS256");
    expect((await signInWith(sign({ header: { alg: "PS256" }, signedBy: other }))).status).toBe(401);
  });

  it("is the only way in: the development sign-in is closed", async () => {
    expect((await signInWith(devToken("alice", "admin"))).status).toBe(401);
  });
});

describe("Microsoft's keys", () => {
  it("are fetched once for many requests", async () => {
    await restart();
    for (let count = 0; count < 3; count += 1) expect((await signInWith(sign({}))).status).toBe(200);
    expect(requestedUrls).toEqual([KEYS_URL]);
  });

  it.each<[string, () => Response | Promise<Response>]>([
    [
      "cannot be reached",
      () => Promise.reject(new TypeError("fetch failed", { cause: new Error("ECONNRESET") })),
    ],
    ["answer with an error", () => new Response("down", { status: 502 })],
  ])("are not the person's fault when they %s", async (_name, answer) => {
    const working = publicKeys;
    publicKeys = answer;
    try {
      await restart();
      const response = await signInWith(sign({}));
      expect(response.status).toBe(503);
      expect(response.body.code).toBe("service_unavailable");
      const entry = logs.entries().find((line) => line.level === "error");
      expect(entry?.error).toMatch(/Caused by: .*(ECONNRESET|fetch failed|200 OK)/s);
    } finally {
      publicKeys = working;
    }
    expect((await signInWith(sign({}))).status).toBe(200);
  });
});
