"use strict";

const { idColumn, timestamp } = require("./helpers/baseColumns.cjs");

// One transaction: a step that fails leaves nothing behind, so the migration can run again.
module.exports = {
  up: (queryInterface, Sequelize) =>
    queryInterface.sequelize.transaction(async (transaction) => {
      const columns = {
        ...idColumn(Sequelize),
        event: { type: Sequelize.STRING(100), allowNull: false },
        entity_id: { type: Sequelize.UUID },
        changed: { type: Sequelize.JSONB, allowNull: false },
        actor_id: { type: Sequelize.UUID },
        actor_name: { type: Sequelize.STRING(200), allowNull: false },
        request_id: { type: Sequelize.STRING(64) },
        created_at: timestamp(Sequelize),
      };
      await queryInterface.createTable("audit_logs", columns, { transaction });
      await queryInterface.addIndex("audit_logs", ["created_at", "id"], { transaction });
      await queryInterface.addIndex("audit_logs", ["entity_id"], { transaction });
      await queryInterface.sequelize.query(
        `CREATE FUNCTION reject_audit_log_change() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN RAISE EXCEPTION 'audit_logs is append-only'; END $$;
         CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_logs
           FOR EACH STATEMENT EXECUTE FUNCTION reject_audit_log_change();`,
        { transaction },
      );
    }),
  down: (queryInterface) =>
    queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable("audit_logs", { transaction });
      await queryInterface.sequelize.query("DROP FUNCTION reject_audit_log_change()", { transaction });
    }),
};
