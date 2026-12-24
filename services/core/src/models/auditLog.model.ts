import { DataTypes, Model } from "sequelize";
import type { IAuditLog } from "@repo/types/lib/schema/auditLog";
import { sequelize } from "../config/database";

export class AuditLog extends Model<IAuditLog, Partial<IAuditLog>> {}

AuditLog.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    event: { type: DataTypes.STRING(100), allowNull: false },
    entity_id: { type: DataTypes.UUID },
    changed: { type: DataTypes.JSONB, allowNull: false },
    actor_id: { type: DataTypes.UUID },
    actor_name: { type: DataTypes.STRING(200), allowNull: false },
    request_id: { type: DataTypes.STRING(64) },
    created_at: { type: DataTypes.DATE(3), allowNull: false, defaultValue: DataTypes.NOW },
  },
  // Append-only: a trigger in the migration refuses updates and deletes.
  { sequelize, tableName: "audit_logs", updatedAt: false, paranoid: false },
);
