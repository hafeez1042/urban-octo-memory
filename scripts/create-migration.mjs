#!/usr/bin/env node
// Writes an empty migration in the style of the others, to be filled in.
// Usage: pnpm --filter @services/core migration:create add-status-to-orders
import { writeFileSync } from "node:fs";
import path from "node:path";

const name = process.argv[2] ?? "";
if (!/^[a-z\d]+(-[a-z\d]+)+$/.test(name)) {
  console.error("Usage: pnpm --filter @services/core migration:create add-status-to-orders");
  process.exit(1);
}

const timestamp = new Date().toISOString().replaceAll(/\D/g, "").slice(0, 14);
const file = `services/core/migrations/${timestamp}-${name}.cjs`;
const text = `"use strict";

// One transaction: a step that fails leaves nothing behind, so the migration can run again.
module.exports = {
  up: (queryInterface, Sequelize) =>
    queryInterface.sequelize.transaction(async (transaction) => {
      const status = { type: Sequelize.STRING(20) };
      await queryInterface.addColumn("orders", "status", status, { transaction });
    }),
  down: (queryInterface) => queryInterface.removeColumn("orders", "status"),
};
`;
writeFileSync(path.resolve(import.meta.dirname, "..", file), text, { flag: "wx" });
console.log(`created ${file}\nIt still holds an example: write the real change.`);
