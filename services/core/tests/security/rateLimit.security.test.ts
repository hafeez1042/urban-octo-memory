import type { Application } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { devToken } from "../helpers/client";

const LIMIT = 3;
const original = process.env.RATE_LIMIT_PER_MINUTE;

describe("rate limit", () => {
  let app: Application;

  beforeAll(async () => {
    process.env.RATE_LIMIT_PER_MINUTE = String(LIMIT);
    vi.resetModules();
    app = (await import("../../src/app.js")).buildApp();
  });
  afterAll(async () => {
    process.env.RATE_LIMIT_PER_MINUTE = original;
    await (await import("../../src/config/database.js")).sequelize.close();
  });

  it("answers 429 per user, not for everyone", async () => {
    const call = (name: string) =>
      request(app).get("/api/v1/me").set("Authorization", `Bearer ${devToken(name, "member")}`);
    for (let count = 0; count < LIMIT; count += 1) expect((await call("alice")).status).toBe(200);

    const limited = await call("alice");
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe("rate_limited");
    expect((await call("bob")).status).toBe(200);
  });
});
