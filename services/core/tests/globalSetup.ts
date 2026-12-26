import type { TestProject } from "vitest/node";
import { runMigrations, startDatabase } from "./helpers/database";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** An in-memory database for all tests. `TEST_DATABASE_URL` uses a real server instead. */
export const setup = async (project: TestProject) => {
  const external = process.env.TEST_DATABASE_URL;
  const database = external ? { databaseUrl: external, stop: undefined } : await startDatabase();
  await runMigrations(database.databaseUrl, "db:migrate");
  project.provide("databaseUrl", database.databaseUrl);
  return database.stop;
};
