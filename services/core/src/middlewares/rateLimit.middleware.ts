import { ipKeyGenerator, rateLimit, type Options } from "express-rate-limit";
import { requestContext } from "@repo/backend/lib/context/requestContext";
import { AppError } from "@repo/backend/lib/errors/AppError";
import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { env } from "../config/env";

const WINDOW_MS = 60_000;
/** Several signed-in users can share one office IP. */
const IP_MULTIPLIER = 5;

const options: Partial<Options> = {
  windowMs: WINDOW_MS,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new AppError(ApiErrorCodeEnum.RATE_LIMITED)),
};

/** Counters are per process. Pass a shared `store` when running several instances. */
export const ipRateLimit = rateLimit({ ...options, limit: env.RATE_LIMIT_PER_MINUTE * IP_MULTIPLIER });

export const actorRateLimit = rateLimit({
  ...options,
  limit: env.RATE_LIMIT_PER_MINUTE,
  keyGenerator: (req) => requestContext.actorId() ?? ipKeyGenerator(req.ip ?? ""),
});
