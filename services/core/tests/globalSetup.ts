import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

const migrate = (databaseUrl: string) =>
  promisify(execFile)(process.execPath, ["node_modules/sequelize-cli/lib/sequelize", "db:migrate"], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });

/** Real Postgres compiled to WebAssembly, so tests need no server. `TEST_DATABASE_URL` overrides it. */
export const setup = async (project: TestProject) => {
  const external = process.env.TEST_DATABASE_URL;
  if (external) {
    await migrate(external);
    project.provide("databaseUrl", external);
    return;
  }
  const database = await PGlite.create();
  const server = new PGLiteSocketServer({ db: database, host: "127.0.0.1", port: 0, maxConnections: 5 });
  const ready = new Promise<{ port: number }>((resolve) => {
    server.addEventListener("listening", (event) => resolve((event as CustomEvent).detail));
  });
  await server.start();
  const { port } = await ready;
  const databaseUrl = `postgres://postgres@127.0.0.1:${port}/postgres`;
  await migrate(databaseUrl);
  project.provide("databaseUrl", databaseUrl);

  return async () => {
    await server.stop();
    await database.close();
  };
};
