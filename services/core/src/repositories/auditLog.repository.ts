import { Op, type WhereOptions } from "sequelize";
import { BaseRepository } from "@repo/backend/lib/repositories/BaseRepository.sequelize";
import type { IAuditLog } from "@repo/types/lib/schema/auditLog";
import { AuditLog } from "../models/auditLog.model";

export class AuditLogRepository extends BaseRepository<IAuditLog> {
  protected override readonly pagination = "cursor";

  constructor() {
    super(AuditLog);
  }

  protected getSearchQuery(text: string): WhereOptions {
    return { [Op.or]: [{ event: { [Op.iLike]: `%${text}%` } }, { actor_name: { [Op.iLike]: `%${text}%` } }] };
  }

  /** Only `audit_log.read` reaches this, and that permission covers the whole log. */
  protected getScope(): undefined {
    return undefined;
  }
}

export const auditLogRepository = new AuditLogRepository();
