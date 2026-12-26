import { afterAll, beforeEach, inject } from "vitest";
import { logger } from "@repo/backend/lib/helpers/logger";

process.env.NODE_ENV = "test";
process.env.AUTH_MODE = "dev";
process.env.DATABASE_URL = inject("databaseUrl");
// The in-memory database has one connection to give.
process.env.DATABASE_POOL_MAX = process.env.TEST_DATABASE_URL ? "5" : "1";
process.env.RATE_LIMIT_PER_MINUTE = "100000";
logger.silent = true;

beforeEach(async () => {
  const { sequelize } = await import("../src/config/database.js");
  await sequelize.query("ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_append_only");
  const [tables] = await sequelize.query(
    `SELECT quote_ident(tablename) AS name FROM pg_tables
     WHERE schemaname = 'public' AND tablename <> 'SequelizeMeta'`,
  );
  const names = (tables as { name: string }[]).map((table) => table.name).join(", ");
  await sequelize.query(`TRUNCATE ${names} CASCADE`);
  await sequelize.query("ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_append_only");
});

afterAll(async () => {
  const { sequelize } = await import("../src/config/database.js");
  await sequelize.close();
});
