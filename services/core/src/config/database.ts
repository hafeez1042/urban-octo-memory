import { Sequelize } from "sequelize";
import { env } from "./env";

export const sequelize = new Sequelize(env.DATABASE_URL, {
  dialect: "postgres",
  logging: false,
  pool: { max: env.DATABASE_POOL_MAX },
  define: {
    underscored: true,
    paranoid: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    deletedAt: "deleted_at",
  },
  dialectOptions: env.DATABASE_SSL ? { ssl: { rejectUnauthorized: true } } : {},
});
