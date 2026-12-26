import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

/** PostgreSQL compiled to WebAssembly: real SQL without a server. */
export const startDatabase = async () => {
  const database = await PGlite.create();
  const server = new PGLiteSocketServer({ db: database, host: "127.0.0.1", port: 0, maxConnections: 5 });
  const ready = new Promise<{ port: number }>((resolve) => {
    server.addEventListener("listening", (event) => resolve((event as CustomEvent).detail));
  });
  await server.start();
  const { port } = await ready;
  return {
    databaseUrl: `postgres://postgres@127.0.0.1:${port}/postgres`,
    stop: async () => {
      await server.stop();
      await database.close();
    },
  };
};

/** The same command as `pnpm db:migrate`. */
export const runMigrations = (databaseUrl: string, ...args: string[]) =>
  promisify(execFile)(process.execPath, ["node_modules/sequelize-cli/lib/sequelize", ...args], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
