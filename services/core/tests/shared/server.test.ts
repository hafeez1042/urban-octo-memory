import { type ChildProcess, spawn } from "node:child_process";
import { createServer, get, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, inject, it } from "vitest";
import { sequelize } from "../../src/config/database";
import { devToken } from "../helpers/client";

const START = ["--require", "ts-node/register/transpile-only", "src/server.ts"];
const isWindows = process.platform === "win32";
const children = new Set<ChildProcess>();
const servers = new Set<Server>();
afterEach(() => {
  for (const child of children) child.kill("SIGKILL");
  for (const server of servers) server.close();
});

/** A port that is taken until the test ends, or free again at once. */
const takePort = async (isFreed: boolean) => {
  const server = createServer().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  if (isFreed) await new Promise((resolve) => server.close(resolve));
  else servers.add(server);
  return port;
};

const start = (settings: Record<string, string>) => {
  const env = { ...process.env, DATABASE_URL: inject("databaseUrl"), LOG_LEVEL: "info", ...settings };
  const child = spawn(process.execPath, START, { env });
  children.add(child);
  let output = "";
  child.stdout.on("data", (chunk) => void (output += chunk));
  child.stderr.on("data", (chunk) => void (output += chunk));
  const ended = new Promise<number | null>((resolve) => {
    child.once("exit", (code) => {
      children.delete(child);
      resolve(code);
    });
  });
  const says = async (text: string) => {
    await expect.poll(() => output, { timeout: 20_000, interval: 50 }).toContain(text);
  };
  return { child, ended, says, output: () => output };
};

/** `accepted` resolves when the server has begun with the request, `status` when it has answered. */
const call = (port: number) => {
  const headers = {
    Authorization: `Bearer ${devToken("alice", "member")}`,
    Connection: "close",
    Expect: "100-continue",
  };
  const request = get({ host: "127.0.0.1", port, path: "/api/v1/me", headers });
  const status = new Promise<number | undefined>((resolve, reject) => {
    request.once("response", (response: IncomingMessage) => resolve(response.resume().statusCode));
    request.once("error", reject);
  });
  return { accepted: new Promise((resolve) => request.once("continue", resolve)), status };
};

describe("the server", () => {
  it.skipIf(isWindows)(
    "finishes a running request before it stops",
    async () => {
      const port = await takePort(true);
      const server = start({ PORT: String(port) });
      await server.says("API listening");
      expect(await call(port).status).toBe(200);

      const lock = await sequelize.transaction();
      await sequelize.query("LOCK TABLE users IN ACCESS EXCLUSIVE MODE", { transaction: lock });
      const running = call(port);
      await running.accepted;
      server.child.kill("SIGTERM");
      await server.says("Shutting down");
      await expect(call(port).status).rejects.toThrow("ECONNREFUSED");
      expect(server.child.exitCode).toBeNull();

      await lock.rollback();
      expect(await running.status).toBe(200);
      expect(await server.ended).toBe(0);
    },
    30_000,
  );

  it("says so and stops when its port is taken", async () => {
    const server = start({ PORT: String(await takePort(false)) });
    expect(await server.ended).toBe(1);
    expect(server.output()).toContain("Startup failed");
    expect(server.output()).toContain("EADDRINUSE");
  }, 30_000);

  it("does not start without its database, and keeps the password to itself", async () => {
    const DATABASE_URL = `postgres://app:hunter2@127.0.0.1:${await takePort(true)}/app`;
    const server = start({ DATABASE_URL });
    expect(await server.ended).toBe(1);
    expect(server.output()).toContain("ECONNREFUSED");
    expect(server.output()).toContain("Database is unreachable");
    expect(server.output()).not.toContain("hunter2");
    expect(server.output()).not.toContain("API listening");
  }, 30_000);
});
