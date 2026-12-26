import { DataTypes, Model } from "sequelize";
import type { IUser } from "@repo/types/lib/schema/user";
import { sequelize } from "../config/database";
import { baseAttributes } from "./baseAttributes";

export class User extends Model<IUser, Partial<IUser>> {}

User.init(
  {
    ...baseAttributes(),
    external_id: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    email: { type: DataTypes.STRING(320), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    role: { type: DataTypes.STRING(30), allowNull: false },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { sequelize, tableName: "users" },
);
