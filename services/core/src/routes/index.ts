import { json, Router } from "express";
import { healthController } from "../controllers/health.controller";
import { sessionController } from "../controllers/session.controller";
import { authenticateRequest } from "../middlewares/authenticateRequest.middleware";
import { actorRateLimit, ipRateLimit } from "../middlewares/rateLimit.middleware";
import { auditLogRoutes } from "./auditLog.routes";
import { exampleTaskRoutes } from "./exampleTask.routes";

const BODY_LIMIT = "100kb";

export const routes: Router = Router();

routes.get("/health", healthController.live);
routes.get("/health/ready", ipRateLimit, healthController.ready);

// Everything below requires a signed-in user.
routes.use(ipRateLimit, authenticateRequest, actorRateLimit, json({ limit: BODY_LIMIT }));
routes.get("/me", sessionController.me);
routes.use("/audit-logs", auditLogRoutes);
routes.use("/example-tasks", exampleTaskRoutes);
// scaffold:routes
