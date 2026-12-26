"use strict";

const { baseColumns } = require("./helpers/baseColumns.cjs");

// One transaction: a step that fails leaves nothing behind, so the migration can run again.
module.exports = {
  up: (queryInterface, Sequelize) =>
    queryInterface.sequelize.transaction(async (transaction) => {
      const columns = {
        ...baseColumns(Sequelize),
        title: { type: Sequelize.STRING(200), allowNull: false },
        description: { type: Sequelize.TEXT, allowNull: false, defaultValue: "" },
        completed: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      };
      await queryInterface.createTable("example_tasks", columns, { transaction });
      await queryInterface.addIndex("example_tasks", ["created_by", "created_at"], { transaction });
      await queryInterface.addIndex("example_tasks", ["created_at", "id"], { transaction });
      await queryInterface.addIndex("example_tasks", ["deleted_at"], { transaction });
    }),
  down: (queryInterface) => queryInterface.dropTable("example_tasks"),
};
