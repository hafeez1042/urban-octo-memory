import { eventBus } from "@repo/backend/lib/events/eventBus";
import { auditLogService } from "../services/auditLog.service";

export const registerSubscribers = () => {
  eventBus.reset();
  eventBus.subscribeBeforeCommit(auditLogService.record);
};
