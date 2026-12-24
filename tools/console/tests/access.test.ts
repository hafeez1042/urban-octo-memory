import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startFakeAzure, TOKEN } from "./helpers/fakeAzure.ts";
import { startConsole, type IConsole } from "./helpers/startConsole.ts";

let app: IConsole;
beforeAll(async () => {
  app = await startConsole();
});
afterAll(() => app.stop());

/** `fetch` corrects paths and forbids some headers; this sends exactly what it is told. */
const send = (route: string, { headers = {}, method = "GET", body = "" } = {}) =>
  new Promise<http.IncomingMessage>((resolve, reject) => {
    const host = `localhost:${app.port}`;
    http
      .request({
        host: "127.0.0.1",
        port: app.port,
        path: route,
        method,
        headers: { host, ...headers },
        agent: false,
      })
      .on("response", (response) => resolve(response.resume()))
      .on("error", reject)
      .end(body);
  });

const statusOf = async (...args: Parameters<typeof send>) => (await send(...args)).statusCode;

describe("who may use the console", () => {
  it("answers only this computer's own page", async () => {
    const own = `localhost:${app.port}`;
    expect(await statusOf("/api/settings")).toBe(200);
    expect(await statusOf("/api/settings", { headers: { origin: `http://${own}` } })).toBe(200);
    for (const route of ["/api/settings", "/api/live", "/"]) {
      expect(await statusOf(route, { headers: { origin: "https://evil.example" } })).toBe(403);
      expect(await statusOf(route, { headers: { origin: "null" } })).toBe(403);
      expect(await statusOf(route, { headers: { host: `evil.example:${app.port}` } })).toBe(403);
    }
  });

  it("does not load anything for another website", async () => {
    const load = (site: string) => statusOf("/api/chats", { headers: { "sec-fetch-site": site } });
    expect(await load("cross-site")).toBe(403);
    expect(await load("same-site")).toBe(403);
    expect(await load("same-origin")).toBe(200);
    expect(await load("none")).toBe(200);
  });

  it("cannot be reached from the network", async () => {
    const outside = http.request({
      host: "0.0.0.0",
      port: app.port,
      path: "/",
      headers: { host: "0.0.0.0" },
    });
    const status = new Promise((resolve) => {
      outside.on("response", (response) => resolve(response.statusCode)).on("error", () => resolve(403));
    });
    outside.end();
    expect(await status).toBe(403);
  });

  it("cannot be shown inside another website", async () => {
    for (const route of ["/", "/tasks", "/api/settings"]) {
      expect((await send(route)).headers["x-frame-options"]).toBe("DENY");
    }
  });
});

describe("what a request may contain", () => {
  it("must be JSON of a reasonable size", async () => {
    const post = (type: string, body: string) =>
      statusOf("/api/tasks", { method: "POST", headers: { "content-type": type }, body });
    // A form on another website can send text/plain without asking first.
    expect(await post("text/plain", '{"title":"x","prompt":""}')).toBe(415);
    expect(await post("application/json", "{")).toBe(400);
    expect(
      await post("application/json", JSON.stringify({ title: "x", prompt: "x".repeat(5_000_000) })),
    ).toBe(413);
  });

  it("must have the right shape", async () => {
    expect(await app.call("POST", "/tasks", { title: " ", prompt: "" })).toEqual({
      status: 422,
      body: { message: "Enter a title." },
    });
    const long = await app.call("POST", "/chats", { text: "x".repeat(100_001) });
    expect(long.body.message).toBe("That is too long. Put it in a file, and name the file here.");
    expect((await app.call("POST", "/tasks", { title: "x", prompt: "", branch: "main" })).status).toBe(422);
    expect((await app.call("PATCH", "/settings", { parallel: 99 })).status).toBe(422);
    expect((await app.call("PATCH", "/settings", { checks: [" "] })).status).toBe(422);
    expect((await app.call("PATCH", "/settings", { azure: { token: "x" } })).status).toBe(422);
    expect((await app.call("GET", "/chats/..%2F..%2Fetc")).status).toBe(422);
  });

  it("does not break the server when it makes no sense", async () => {
    expect(await statusOf("/api/tasks/%")).toBe(404);
    expect(await statusOf("/api/nothing")).toBe(404);
    expect(await statusOf("/api/tasks/C-999")).toBe(404);
    await send("//");
    await send("/%");
    expect(await statusOf("/api/tasks")).toBe(200);
  });
});

describe("the saved access token", () => {
  it("is kept from other users and never leaves the server", async () => {
    const azure = await startFakeAzure(app.home);
    const connection = { organizationUrl: azure.url, project: "Shop", repository: "web" };
    expect((await app.call("POST", "/azure/connect", { ...connection, token: TOKEN })).status).toBe(200);
    azure.close();

    const file = path.join(app.root, ".pm/console/settings.json");
    expect(fs.readFileSync(file, "utf8")).toContain(TOKEN);
    if (process.platform !== "win32") expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    // The project itself ignores nothing.
    expect(app.git("status", "--porcelain", "--untracked-files=all")).toBe("");
    expect(JSON.stringify((await app.call("GET", "/settings")).body)).not.toContain(TOKEN);
    for (const suffix of ["", "?raw", "?url", "?import&raw", "?inline"]) {
      const response = await fetch(
        `${app.url}/@fs${path.posix.join("/", file.replaceAll("\\", "/"))}${suffix}`,
      );
      expect(await response.text()).not.toContain(TOKEN);
    }
  });
});
