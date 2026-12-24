import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { IMcpServer, IPlan, ISettings, ITask } from "../shared/types.ts";
import { startConsole, type IConsole } from "./helpers/startConsole.ts";

let app: IConsole;
beforeAll(async () => {
  app = await startConsole();
});
afterAll(() => app.stop());

const read = async () => (await app.call<ISettings>("GET", "/settings")).body;
const write = (name: string, value: unknown) =>
  fs.writeFileSync(path.join(app.root, name), typeof value === "string" ? value : JSON.stringify(value));

describe("settings", () => {
  it("name the project and its branch, and survive a restart", async () => {
    await app.call("PATCH", "/settings", { parallel: 3 });
    await app.restart();
    expect(await read()).toMatchObject({ project: "app", branch: "main", parallel: 3 });
  });

  it("find the checks of the project, until others are chosen", async () => {
    expect((await read()).checks).toEqual([]);
    write("package.json", {
      scripts: { test: 'echo "Error: no test specified" && exit 1', dev: "vite", lint: "x" },
    });
    expect((await read()).checks).toEqual(["npm run lint"]);
    write("package.json", { scripts: { "test:e2e": "x", test: "x", build: "x", "test:e2e:changed": "x" } });
    write("pnpm-lock.yaml", "");
    expect((await read()).checks).toEqual(["pnpm run build", "pnpm run test", "pnpm run test:e2e:changed"]);

    await app.call("PATCH", "/settings", { checks: ["make test"] });
    expect((await read()).checks).toEqual(["make test"]);
    // None at all: those of the project again.
    await app.call("PATCH", "/settings", { checks: [] });
    expect((await read()).checks).toEqual(["pnpm run build", "pnpm run test", "pnpm run test:e2e:changed"]);
    fs.rmSync(path.join(app.root, "pnpm-lock.yaml"));
  });

  it("read files that an editor on Windows has marked", async () => {
    write("package.json", `\uFEFF${JSON.stringify({ scripts: { test: "x" } })}`);
    expect((await read()).checks).toEqual(["npm run test"]);
  });

  it("test a task as it is in its own folder, whatever is being edited beside it", async () => {
    const test = "node -e 0";
    write("package.json", { scripts: { test } });
    app.git("add", "package.json");
    app.git("commit", "-qm", "tests");
    const commandsOf = async (title: string) => {
      const { body } = await app.call<ITask>("POST", "/tasks", { title, prompt: "" });
      await app.waitFor(body.id, "done");
      const { log } = await app.readTask(body.id);
      return log.filter(({ kind }) => kind === "command").map(({ text }) => text);
    };
    write("package.json", { scripts: { test, lint: "not-there-yet" } });
    expect(await commandsOf("While a script is being added")).toEqual(["npm run test"]);

    write("package.json", "<<<<<<< HEAD\n{}\n=======\n{}\n>>>>>>> other\n");
    expect((await read()).checks).toEqual([]);
    expect(await commandsOf("Halfway a merge")).toEqual(["npm run test"]);
    app.git("checkout", "-q", "package.json");
  });
});

describe("the build plan", () => {
  const plan = async () => (await app.call<{ plan: IPlan | null }>("GET", "/tasks")).body.plan;

  it("shows what the build agent writes, also while it is writing", async () => {
    expect(await plan()).toBeNull();
    const task = { id: "T1", title: "Login", status: "blocked", blockedReason: "Which tenant?" };
    write(".pm/tasks.json", { tasks: [{ ...task, attempts: 2 }] });
    write(".pm/BLOCKED.md", "Decide the tenant");
    const expected = { blocked: "Decide the tenant", tasks: [task] };
    expect(await plan()).toEqual(expected);

    write(".pm/tasks.json", '{ "tasks": [{ "id": "T1", "ti');
    expect(await plan()).toEqual(expected);
    write(".pm/tasks.json", { tasks: "many" });
    expect(await plan()).toEqual(expected);
    fs.rmSync(path.join(app.root, ".pm/tasks.json"));
    expect(await plan()).toBeNull();
  });
});

describe("MCP servers", () => {
  const file = () => path.join(app.root, ".mcp.json");
  const saved = () => JSON.parse(fs.readFileSync(file(), "utf8")) as { mcpServers: Record<string, unknown> };
  const add = (name: string, target: string) => app.call("POST", "/mcp-servers", { name, target });

  it("are added and removed, and the rest of the file stays", async () => {
    const other = { command: "node", args: ["other.js"], env: { KEY: "${KEY}" } };
    write(".mcp.json", { mcpServers: { other } });
    await add("files", 'npx -y server "/my path"');
    await add("web", "https://mcp.example.com");
    expect((await add("web", "x")).status).toBe(409);
    expect((await add("not a name", "x")).status).toBe(422);
    expect(saved()).toEqual({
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

  it("keep quoted parts of a command together, wherever the quotes are", async () => {
    await add("quoted", `npx x --header="X: y z" --name='a b' "" C:\\tools\\x`);
    expect(saved().mcpServers.quoted).toEqual({
      command: "npx",
      args: ["x", "--header=X: y z", "--name=a b", "", "C:\\tools\\x"],
    });
  });

  it("can be used by Claude without asking, and are not started for a review", async () => {
    write(".mcp.json", { mcpServers: { "my docs": { command: "node" } } });
    const { body } = await app.call<{ id: string }>("POST", "/tasks", { title: "Read the docs", prompt: "" });
    await app.waitFor(body.id, "done");
    const [build, review] = app.claudeCalls().slice(-2);
    expect(build?.args[build.args.indexOf("--allowedTools") + 1]).toContain("mcp__my_docs");
    expect(build?.args[build.args.indexOf("--mcp-config") + 1]).toBe(file());
    expect(review?.args.filter((arg) => arg.includes("mcp"))).toEqual(["--strict-mcp-config"]);
  });

  it("say which file is damaged, and leave it alone", async () => {
    write(".mcp.json", "{ not json");
    expect((await app.call("GET", "/mcp-servers")).body.message).toContain(".mcp.json is not readable JSON");
    expect((await add("web", "x")).status).toBe(500);
    expect(fs.readFileSync(file(), "utf8")).toBe("{ not json");
  });
});
