import { useCursorQuery } from "@/hooks/useQuery";
import { auditLogService } from "@/services/auditLog.service";

const PAGE_SIZE = 50;

export const useGetAuditLogs = () =>
  useCursorQuery({
    key: ["audit-logs"],
    load: (cursor) => auditLogService.getPage({ limit: PAGE_SIZE, cursor }),
  });
