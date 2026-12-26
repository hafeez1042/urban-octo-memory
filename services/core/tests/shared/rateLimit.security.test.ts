import request from "supertest";
import { describe, expect, it } from "vitest";
import { devToken } from "../helpers/client";
import { startApp } from "../helpers/startApp";

const LIMIT = 3;
/** Several people can share one address, so an address may do more than a person. */
const ADDRESS_LIMIT = LIMIT * 5;
const startLimited = (proxies: number) =>
  startApp({ RATE_LIMIT_PER_MINUTE: String(LIMIT), TRUST_PROXY_HOPS: String(proxies) });

/** How many of `count` calls were let through. */
const countAllowed = async (count: number, send: (index: number) => PromiseLike<{ status: number }>) => {
  const statuses: number[] = [];
  for (let index = 0; index < count; index += 1) statuses.push((await send(index)).status);
  expect(statuses.lastIndexOf(429), "once refused, always refused").toBe(count - 1);
  return statuses.indexOf(429);
};

describe("rate limit", () => {
  it("answers 429 per person, not for everyone", async () => {
    const app = await startLimited(0);
    const call = (name: string) =>
      request(app)
        .get("/api/v1/me")
        .set("Authorization", `Bearer ${devToken(name, "member")}`);
    expect(await countAllowed(LIMIT + 2, () => call("alice"))).toBe(LIMIT);

    const limited = await call("alice");
    expect(limited.body.code).toBe("rate_limited");
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
    expect((await call("bob")).status).toBe(200);
  });

  it("also slows down someone who is not signed in, whatever they send", async () => {
    const app = await startLimited(0);
    const attempts = [
      () => request(app).get("/api/v1/me").set("Authorization", "Bearer guess"),
      () => request(app).post("/api/v1/me").set("Content-Type", "application/json").send("{broken"),
      () => request(app).get("/api/v1/health/ready"),
    ];
    const send = (index: number) => attempts[index % attempts.length]!();
    expect(await countAllowed(ADDRESS_LIMIT + 3, send)).toBe(ADDRESS_LIMIT);
    expect((await request(app).get("/api/v1/health")).status).toBe(200);
  });

  it("cannot be escaped with an invented address", async () => {
    const app = await startLimited(0);
    const send = (index: number) => request(app).get("/api/v1/me").set("X-Forwarded-For", `10.0.0.${index}`);
    expect(await countAllowed(ADDRESS_LIMIT + 3, send)).toBe(ADDRESS_LIMIT);
  });

  it("behind one proxy counts by the address the proxy saw, without its port", async () => {
    const app = await startLimited(1);
    const from = (forwardedFor: string) =>
      request(app).get("/api/v1/me").set("X-Forwarded-For", forwardedFor);
    const send = (index: number) => from(`6.6.6.${index}, 203.0.113.9:${40_000 + index}`);
    expect(await countAllowed(ADDRESS_LIMIT + 3, send)).toBe(ADDRESS_LIMIT);
    expect((await from("203.0.113.10")).status).toBe(401);
  });
});
