import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../helpers/client";

describe("health", () => {
  it.each(["/api/v1/health", "/api/v1/health/ready"])("%s answers without a sign-in", async (path) => {
    const response = await request(app).get(path);
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });
});
