import { logger } from "@repo/backend/lib/helpers/logger";
import { sequelize } from "../config/database";

export const healthRepository = {
  canConnect: () =>
    sequelize.query("SELECT 1").then(
      () => true,
      (error: unknown) => {
        logger.error("Database check failed", { error });
        return false;
      },
    ),
  close: () => sequelize.close(),
};
