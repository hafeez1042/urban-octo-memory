import request from "supertest";
import { describe, expect, it } from "vitest";
import { app, signInAs } from "../helpers/client";

const OWN_ORIGIN = "http://localhost:3021";
const preflight = (origin: string) =>
  request(app)
    .options("/api/v1/me")
    .set({
      Origin: origin,
      "Access-Control-Request-Method": "PATCH",
      "Access-Control-Request-Headers": "authorization",
    });

describe("response headers", () => {
  it("are safe on success, on refusal and on a missing address", async () => {
    const responses = [
      await signInAs("alice").get("/me"),
      await request(app).get("/api/v1/me"),
      await request(app).get("/nothing"),
    ];
    expect(responses.map((response) => response.status)).toEqual([200, 401, 404]);
    for (const { headers } of responses) {
      expect(headers).toMatchObject({
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "x-frame-options": "SAMEORIGIN",
        "strict-transport-security": expect.stringContaining("max-age="),
        "content-security-policy": expect.stringContaining("default-src 'self'"),
      });
      expect(headers).not.toHaveProperty("x-powered-by");
      expect(headers).not.toHaveProperty("set-cookie");
    }
  });

  it("let only the web app read answers in a browser", async () => {
    const own = await request(app).get("/api/v1/health").set("Origin", OWN_ORIGIN);
    expect(own.headers["access-control-allow-origin"]).toBe(OWN_ORIGIN);
    expect(own.headers["access-control-expose-headers"]).toContain("X-Request-Id");

    for (const origin of ["https://evil.example", `${OWN_ORIGIN}.evil.example`, "null"]) {
      for (const response of [
        await request(app).get("/api/v1/health").set("Origin", origin),
        await preflight(origin),
      ]) {
        // A browser hands the answer over only when this names the page's own origin.
        expect(response.headers["access-control-allow-origin"]).toBe(OWN_ORIGIN);
        expect(response.headers).not.toHaveProperty("access-control-allow-credentials");
      }
    }
  });
});
