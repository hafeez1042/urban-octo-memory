import { BaseController } from "@repo/backend/lib/controller/BaseController";
import type { IAuditLog } from "@repo/types/lib/schema/auditLog";
import { auditLogService } from "../services/auditLog.service";

export class AuditLogController extends BaseController<IAuditLog> {
  constructor() {
    super(auditLogService);
  }
}

export const auditLogController = new AuditLogController();
