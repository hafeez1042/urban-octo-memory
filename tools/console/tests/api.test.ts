import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { IChat, IChatSummary, IMcpServer, IPlan, ISettings, ITask, IWorkItem } from "../shared/types.ts";
import { startFakeAzure, TOKEN } from "./helpers/fakeAzure.ts";
import { sleep, startConsole, type IConsole } from "./helpers/startConsole.ts";

let app: IConsole;
beforeAll(async () => {
  app = await startConsole();
});
afterAll(() => app.stop());

const rawStatus = (headers: Record<string, string>, route = "/api/settings") =>
  new Promise<number | undefined>((resolve, reject) => {
    http
      .get({ host: "127.0.0.1", port: app.port, path: route, headers }, (response) => {
        response.resume();
        resolve(response.statusCode);
      })
      .on("error", reject);
  });

const waitForAnswer = async (id: string) => {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    await sleep(100);
    const chat = (await app.call("GET", `/chats/${id}`)).body as IChat;
    if (!chat.isRunning) return chat;
  }
  throw new Error("No answer");
};

describe("access", () => {
  it("answers only this computer's own page", async () => {
    const host = `localhost:${app.port}`;
    expect(await rawStatus({ host })).toBe(200);
    expect(await rawStatus({ host, origin: `http://${host}` })).toBe(200);
    expect(await rawStatus({ host, origin: "https://evil.example" })).toBe(403);
    expect(await rawStatus({ host: `evil.example:${app.port}` })).toBe(403);
  });

  it("does not serve saved settings as a file", async () => {
    await app.call("PATCH", "/settings", { azure: { token: "secret-value" } });
    const file = path.join(app.root, ".pm/console/settings.json");
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    const response = await fetch(`${app.url}/@fs${file}`);
    expect(await response.text()).not.toContain("secret-value");
    expect(response.status).toBe(403);
  });

  it("rejects bad input", async () => {
    expect((await app.call("POST", "/tasks", { title: " " })).status).toBe(422);
    expect((await app.call("PATCH", "/settings", { parallel: 99 })).status).toBe(422);
    expect((await app.call("GET", "/chats/..%2F..%2Fetc")).status).toBe(422);
    expect((await app.call("GET", "/nothing")).status).toBe(404);
  });
});

describe("chats", () => {
  it("starts, lists and continues a chat", async () => {
    const { id } = (await app.call("POST", "/chats", { text: "Hello there" })).body as { id: string };
    expect(((await app.call("GET", `/chats/${id}`)).body as IChat).messages[0]?.text).toBe("Hello there");
    const first = await waitForAnswer(id);
    expect(first.messages).toEqual([
      { role: "user", text: "Hello there", tools: [] },
      { role: "assistant", text: "Answer to: Hello there", tools: ["Bash: Look around"] },
    ]);

    await app.call("POST", `/chats/${id}/messages`, { text: "And again" });
    expect((await waitForAnswer(id)).messages.at(-1)?.text).toBe("Answer to: And again");
    const chats = (await app.call("GET", "/chats")).body as IChatSummary[];
    expect(chats).toHaveLength(1);
    expect(chats[0]?.title).toBe("Hello there");
  });
});

describe("build plan", () => {
  it("shows the state the build agent writes", async () => {
    const pm = path.join(app.root, ".pm");
    const tasks = [{ id: "T1", title: "Login", status: "blocked", blockedReason: "Which tenant?" }];
    fs.writeFileSync(path.join(pm, "tasks.json"), JSON.stringify({ tasks }));
    fs.writeFileSync(path.join(pm, "BLOCKED.md"), "Decide the tenant");
    const { plan } = (await app.call("GET", "/tasks")).body as { plan: IPlan };
    expect(plan).toMatchObject({ blocked: "Decide the tenant", tasks });
  });
});

describe("MCP servers", () => {
  it("adds and removes servers and keeps the rest of the file", async () => {
    const file = path.join(app.root, ".mcp.json");
    const other = { command: "node", args: ["other.js"], env: { KEY: "${KEY}" } };
    fs.writeFileSync(file, JSON.stringify({ mcpServers: { other } }));
    await app.call("POST", "/mcp-servers", { name: "files", target: 'npx -y server "/my path"' });
    await app.call("POST", "/mcp-servers", { name: "web", target: "https://mcp.example.com" });
    expect((await app.call("POST", "/mcp-servers", { name: "web", target: "x" })).status).toBe(409);
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({
      mcpServers: {
        other,
        files: { command: "npx", args: ["-y", "server", "/my path"] },
        web: { type: "http", url: "https://mcp.example.com" },
      },
    });
    await app.call("DELETE", "/mcp-servers/web");
    const servers = (await app.call("GET", "/mcp-servers")).body as IMcpServer[];
    expect(servers.map((server) => server.name)).toEqual(["other", "files"]);
    fs.rmSync(file);
  });
});

describe("Azure DevOps", () => {
  it("connects, imports a work item, pushes and opens a pull request", async () => {
    const azure = await startFakeAzure(path.dirname(app.root));
    const connection = { organizationUrl: `${azure.url}/`, project: "Shop", repository: "web" };
    await app.call("PATCH", "/settings", { checks: ["true"], azure: { ...connection, token: "wrong" } });
    expect((await app.call("POST", "/azure/test")).status).toBe(400);

    await app.call("PATCH", "/settings", { azure: { token: TOKEN } });
    expect((await app.call("POST", "/azure/test")).body).toEqual({ repository: "web" });
    const settings = (await app.call("GET", "/settings")).body as ISettings;
    expect(settings.azure).toEqual({ ...connection, organizationUrl: azure.url, hasToken: true });

    expect((await app.call("POST", "/azure/push")).body).toEqual({ branch: "main" });
    const items = (await app.call("GET", "/azure/work-items")).body as IWorkItem[];
    expect(items).toEqual([{ id: 42, title: "Add export", type: "User Story", state: "New" }]);

    const imported = (await app.call("POST", "/azure/work-items/42/import")).body as ITask;
    expect(imported.prompt).toBe("Export the list & totals\n\nAcceptance criteria:\nCSV");
    const task = await app.waitFor(imported.id, "done");
    const { pullRequestUrl } = (await app.call("POST", `/tasks/${task.id}/pull-request`)).body as ITask;
    expect(pullRequestUrl).toBe(`${azure.url}/Shop/_git/web/pullrequest/7`);
    expect(azure.bodies.at(-1)).toMatchObject({
      sourceRefName: `refs/heads/${task.branch}`,
      targetRefName: "refs/heads/main",
      workItemRefs: [{ id: "42" }],
    });
    expect(app.git("--git-dir", azure.repository, "rev-parse", task.branch)).toBe(app.git("rev-parse", task.branch));
    expect(fs.readFileSync(path.join(app.root, ".git/config"), "utf8")).not.toContain("extraHeader");
    azure.close();
  });
});
