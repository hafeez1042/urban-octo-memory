import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Sequelize } from "sequelize";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runMigrations, startDatabase } from "../helpers/database";

let database: Awaited<ReturnType<typeof startDatabase>>;
let connection: Sequelize;

beforeAll(async () => {
  database = await startDatabase();
  connection = new Sequelize(database.databaseUrl, { logging: false, pool: { max: 1 } });
});
afterAll(async () => {
  await connection.close();
  await database.stop();
});

const migrate = (...args: string[]) => runMigrations(database.databaseUrl, ...args);
const read = async (sql: string) =>
  (await connection.query(sql))[0].map((row) => Object.values(row as object).join(" "));

/** Everything a migration can make, apart from its own list of finished migrations. */
const readStructure = async () => ({
  columns: await read(
    `SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name <> 'SequelizeMeta' ORDER BY 1, 2`,
  ),
  indexes: await read(
    "SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename <> 'SequelizeMeta' ORDER BY 1",
  ),
  constraints: await read(
    "SELECT conrelid::regclass, pg_get_constraintdef(oid) FROM pg_constraint WHERE contype <> 'n' ORDER BY 1, 2",
  ),
  functions: await read("SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace ORDER BY 1"),
  triggers: await read("SELECT tgname FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1"),
});

describe("migrations", () => {
  it("can all be undone, and then run again with the same result", async () => {
    const empty = await readStructure();
    await migrate("db:migrate");
    const first = await readStructure();
    expect(first.columns).toContainEqual(expect.stringMatching(/^users external_id/));
    expect(first.triggers).toEqual(["audit_logs_append_only"]);

    await migrate("db:migrate:undo:all");
    const undone = await readStructure();
    expect({ ...undone, constraints: [] }).toEqual({ ...empty, constraints: [] });

    await migrate("db:migrate");
    expect(await readStructure()).toEqual(first);
  }, 60_000);

  it("leave nothing behind when a step fails, so they can run again", async () => {
    const before = await readStructure();
    const folder = await mkdtemp(path.join(os.tmpdir(), "migrations-"));
    try {
      await symlink(path.resolve("migrations/helpers"), path.join(folder, "helpers"), "junction");
      // Written like ours, but its last step names a column that is not there.
      const source = `const { idColumn } = require("./helpers/baseColumns.cjs");
        module.exports = {
          up: (queryInterface, Sequelize) =>
            queryInterface.sequelize.transaction(async (transaction) => {
              await queryInterface.createTable("half", idColumn(Sequelize), { transaction });
              await queryInterface.addIndex("half", ["nope"], { transaction });
            }),
        };`;
      await writeFile(path.join(folder, "99999999999999-create-half.cjs"), source);
      await expect(migrate("db:migrate", "--migrations-path", folder)).rejects.toMatchObject({
        stderr: expect.stringContaining('column "nope" does not exist'),
      });
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
    expect(await readStructure()).toEqual(before);
  }, 60_000);
});
