import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { AppError } from "./AppError";

export class ValidationError extends AppError {
  constructor(validationErrors: Record<string, string[]>) {
    super(ApiErrorCodeEnum.VALIDATION_FAILED, undefined, { validationErrors });
  }
}
