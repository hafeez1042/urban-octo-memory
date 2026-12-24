import type { IDomainEvent } from "@repo/backend/lib/events/eventBus";
import { requestContext } from "@repo/backend/lib/context/requestContext";
import { BaseServices, type IEntityEvent } from "@repo/backend/lib/services/BaseServices";
import type { IAuditLog } from "@repo/types/lib/schema/auditLog";
import { auditLogRepository } from "../repositories/auditLog.repository";

const SYSTEM_ACTOR_NAME = "System";

export class AuditLogService extends BaseServices<IAuditLog> {
  constructor() {
    super(auditLogRepository, { eventPrefix: "audit_log" });
  }

  /** Runs in the transaction that raised the event, so a change and its entry commit together. */
  record = async (event: IDomainEvent) => {
    const { id = null, changed = [] } = (event.payload ?? {}) as Partial<IEntityEvent>;
    await this.repository.create({
      event: event.name,
      entity_id: id,
      changed,
      actor_id: event.actorId,
      actor_name: requestContext.actor()?.name ?? SYSTEM_ACTOR_NAME,
      request_id: event.requestId ?? null,
    });
  };
}

export const auditLogService = new AuditLogService();
