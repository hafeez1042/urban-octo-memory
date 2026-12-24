"use strict";

const { baseColumns } = require("./helpers/baseColumns.cjs");

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("example_tasks", {
      ...baseColumns(Sequelize),
      title: { type: Sequelize.STRING(200), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: false, defaultValue: "" },
      completed: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
    });
    await queryInterface.addIndex("example_tasks", ["created_by", "created_at"]);
    await queryInterface.addIndex("example_tasks", ["deleted_at"]);
  },
  down: (queryInterface) => queryInterface.dropTable("example_tasks"),
};
