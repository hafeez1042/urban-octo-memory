import { eventBus } from "@repo/backend/lib/events/eventBus";
import { logChange } from "@repo/backend/lib/events/logChange";
import { auditLogService } from "../services/auditLog.service";

export const registerSubscribers = () => {
  eventBus.reset();
  eventBus.subscribeBeforeCommit(auditLogService.record);
  eventBus.subscribe("*", logChange);
};
