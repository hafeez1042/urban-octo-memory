"use strict";

// Millisecond precision matches JavaScript dates, which cursor pagination compares against.
const timestamp = (Sequelize) => ({
  type: Sequelize.DATE(3),
  allowNull: false,
  defaultValue: Sequelize.fn("now"),
});

const idColumn = (Sequelize) => ({
  id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.fn("gen_random_uuid") },
});

const actorColumn = (Sequelize) => ({
  type: Sequelize.UUID,
  references: { model: "users", key: "id" },
  onDelete: "SET NULL",
});

const baseColumns = (Sequelize) => ({
  ...idColumn(Sequelize),
  created_at: timestamp(Sequelize),
  updated_at: timestamp(Sequelize),
  deleted_at: { type: Sequelize.DATE(3) },
  created_by: actorColumn(Sequelize),
  updated_by: actorColumn(Sequelize),
  deleted_by: actorColumn(Sequelize),
});

module.exports = { baseColumns, idColumn, timestamp };
