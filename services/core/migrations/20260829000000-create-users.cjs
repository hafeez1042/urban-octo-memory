"use strict";

const { baseColumns } = require("./helpers/baseColumns.cjs");

module.exports = {
  up: (queryInterface, Sequelize) =>
    queryInterface.createTable("users", {
      ...baseColumns(Sequelize),
      external_id: { type: Sequelize.STRING(100), allowNull: false, unique: true },
      email: { type: Sequelize.STRING(320), allowNull: false },
      name: { type: Sequelize.STRING(200), allowNull: false },
      role: { type: Sequelize.STRING(30), allowNull: false },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
    }),
  down: (queryInterface) => queryInterface.dropTable("users"),
};
