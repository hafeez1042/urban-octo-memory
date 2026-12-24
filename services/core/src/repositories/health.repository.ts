import { sequelize } from "../config/database";

export const healthRepository = {
  canConnect: () =>
    sequelize.query("SELECT 1").then(
      () => true,
      () => false,
    ),
  close: () => sequelize.close(),
};
