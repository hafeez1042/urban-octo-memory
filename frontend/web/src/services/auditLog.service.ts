import type { IAuditLog } from "@repo/types/src/schema/auditLog";
import { AbstractService } from "@/lib/AbstractService";

export class AuditLogService extends AbstractService<IAuditLog> {
  constructor() {
    super("/audit-logs");
  }
}

export const auditLogService = new AuditLogService();
