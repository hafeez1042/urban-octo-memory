import { DataTypes, Model } from "sequelize";
import type { IExampleTask } from "@repo/types/lib/schema/exampleTask";
import { sequelize } from "../config/database";
import { baseAttributes } from "./baseAttributes";

export class ExampleTask extends Model<IExampleTask, Partial<IExampleTask>> {}

ExampleTask.init(
  {
    ...baseAttributes(),
    title: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false, defaultValue: "" },
    completed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  { sequelize, tableName: "example_tasks" },
);
