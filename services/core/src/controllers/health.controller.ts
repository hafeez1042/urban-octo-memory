import type { RequestHandler } from "express";
import { AppError } from "@repo/backend/lib/errors/AppError";
import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { healthService } from "../services/health.service";

const OK = { version: "v1", success: true } as const;

class HealthController {
  live: RequestHandler = (_req, res) => {
    res.json(OK);
  };

  ready: RequestHandler = async (_req, res) => {
    if (!(await healthService.isReady())) throw new AppError(ApiErrorCodeEnum.DATABASE_UNAVAILABLE);
    res.json(OK);
  };
}

export const healthController = new HealthController();
