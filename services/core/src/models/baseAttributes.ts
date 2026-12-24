import { DataTypes } from "sequelize";

/** Mirrors `migrations/helpers/baseColumns.cjs`. */
export const baseAttributes = () => ({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  created_at: { type: DataTypes.DATE(3), allowNull: false },
  updated_at: { type: DataTypes.DATE(3), allowNull: false },
  deleted_at: { type: DataTypes.DATE(3) },
  created_by: { type: DataTypes.UUID },
  updated_by: { type: DataTypes.UUID },
  deleted_by: { type: DataTypes.UUID },
});
