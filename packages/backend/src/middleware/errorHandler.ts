import type { ErrorRequestHandler } from "express";
import { ApiErrorCodeEnum, ERROR_HTTP_STATUS } from "@repo/types/lib/errors";
import type { IAPIV1Response } from "@repo/types/lib/api";
import { requestContext } from "../context/requestContext";
import { AppError } from "../errors/AppError";
import { translateError } from "../errors/translateError";
import { logger } from "../helpers/logger";

export const errorHandler: ErrorRequestHandler<unknown, IAPIV1Response<never>> = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  const error = translateError(err) ?? new AppError(ApiErrorCodeEnum.INTERNAL_ERROR);
  if (error.statusCode >= ERROR_HTTP_STATUS[ApiErrorCodeEnum.INTERNAL_ERROR]) {
    logger.error("Request failed", { method: req.method, path: req.path, error: err });
  }

  res.status(error.statusCode).json({
    version: "v1",
    success: false,
    code: error.code,
    message: error.message,
    errors: error.details.length > 0 ? error.details : [error.message],
    validationErrors: error.validationErrors,
    requestId: requestContext.requestId(),
  });
};
