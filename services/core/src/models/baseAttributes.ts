import { DataTypes } from "sequelize";

/** Mirrors `migrations/helpers/baseColumns.cjs`. */
export const baseAttributes = () => ({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  created_at: { type: DataTypes.DATE(3), allowNull: false, defaultValue: DataTypes.NOW },
  updated_at: { type: DataTypes.DATE(3), allowNull: false, defaultValue: DataTypes.NOW },
  deleted_at: { type: DataTypes.DATE(3) },
  created_by: { type: DataTypes.UUID },
  updated_by: { type: DataTypes.UUID },
  deleted_by: { type: DataTypes.UUID },
});
