import { Router } from "express";
import { authorizationMiddleware } from "@repo/backend/lib/middleware/authorization.middleware";
import { parseQueryMiddleware } from "@repo/backend/lib/middleware/parseQuery.middleware";
import { PermissionEnum } from "@repo/types/lib/schema/user";
import { auditLogController } from "../controllers/auditLog.controller";

export const auditLogRoutes: Router = Router();

auditLogRoutes.get(
  "/",
  authorizationMiddleware([PermissionEnum.AUDIT_LOG_READ]),
  parseQueryMiddleware,
  auditLogController.getAll,
);
