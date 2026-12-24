import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { IMcpServer, IPlan, ISettings } from "../shared/types.ts";
import { startConsole, type IConsole } from "./helpers/startConsole.ts";

let app: IConsole;
beforeAll(async () => {
  app = await startConsole();
});
afterAll(() => app.stop());

describe("settings", () => {
  it("name the project and its branch, and survive a restart", async () => {
    await app.call("PATCH", "/settings", { parallel: 3 });
    await app.restart();
    const { body } = await app.call<ISettings>("GET", "/settings");
    expect(body).toMatchObject({ project: "app", branch: "main", parallel: 3 });
    expect(body.checks).toContain("pnpm test");
  });
});

describe("the build plan", () => {
  it("shows what the build agent writes", async () => {
    const read = async () => (await app.call<{ plan: IPlan | null }>("GET", "/tasks")).body.plan;
    expect(await read()).toBeNull();

    const pm = path.join(app.root, ".pm");
    const tasks = [{ id: "T1", title: "Login", status: "blocked", blockedReason: "Which tenant?" }];
    fs.writeFileSync(path.join(pm, "tasks.json"), JSON.stringify({ tasks: [{ ...tasks[0], attempts: 2 }] }));
    fs.writeFileSync(path.join(pm, "BLOCKED.md"), "Decide the tenant");
    expect(await read()).toEqual({ phase: "init", blocked: "Decide the tenant", tasks });
  });
});

describe("MCP servers", () => {
  const file = () => path.join(app.root, ".mcp.json");
  const add = (name: string, target: string) => app.call("POST", "/mcp-servers", { name, target });

  it("are added and removed, and the rest of the file stays", async () => {
    const other = { command: "node", args: ["other.js"], env: { KEY: "${KEY}" } };
    fs.writeFileSync(file(), JSON.stringify({ mcpServers: { other } }));
    await add("files", 'npx -y server "/my path"');
    await add("web", "https://mcp.example.com");
    expect((await add("web", "x")).status).toBe(409);
    expect((await add("not a name", "x")).status).toBe(422);
    expect(JSON.parse(fs.readFileSync(file(), "utf8"))).toEqual({
      mcpServers: {
        other,
        files: { command: "npx", args: ["-y", "server", "/my path"] },
        web: { type: "http", url: "https://mcp.example.com" },
      },
    });
    await app.call("DELETE", "/mcp-servers/web");
    const { body } = await app.call<IMcpServer[]>("GET", "/mcp-servers");
    expect(body.map((server) => server.name)).toEqual(["other", "files"]);
  });

  it("say which file is damaged, and leave it alone", async () => {
    fs.writeFileSync(file(), "{ not json");
    expect((await app.call("GET", "/mcp-servers")).body.message).toContain(".mcp.json is not readable JSON");
    expect((await add("web", "x")).status).toBe(500);
    expect(fs.readFileSync(file(), "utf8")).toBe("{ not json");
  });
});
