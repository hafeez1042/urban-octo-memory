import type { RequestHandler } from "express";
import { requestContext } from "../context/requestContext";
import { logger } from "../helpers/logger";

export const requestLogMiddleware: RequestHandler = (req, res, next) => {
  const startedAt = performance.now();
  const requestId = requestContext.requestId();
  res.on("close", () => {
    logger.info("request", {
      requestId,
      method: req.method,
      path: req.originalUrl.split("?")[0],
      status: res.statusCode,
      aborted: res.writableFinished ? undefined : true,
      durationMs: Math.round(performance.now() - startedAt),
    });
  });
  next();
};
