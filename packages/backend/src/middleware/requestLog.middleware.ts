import type { RequestHandler } from "express";
import { requestContext } from "../context/requestContext";
import { logger } from "../helpers/logger";

const FIRST_REFUSED = 400;

export const requestLogMiddleware: RequestHandler = (req, res, next) => {
  const startedAt = performance.now();
  const requestId = requestContext.requestId();
  res.on("close", () => {
    logger.log(res.statusCode < FIRST_REFUSED ? "info" : "warn", "request", {
      requestId,
      method: req.method,
      path: req.originalUrl.split("?")[0],
      status: res.statusCode,
      code: res.locals.errorCode,
      aborted: res.writableFinished ? undefined : true,
      durationMs: Math.round(performance.now() - startedAt),
    });
  });
  next();
};
