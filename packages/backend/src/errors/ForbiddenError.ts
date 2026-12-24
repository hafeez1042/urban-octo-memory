import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { AppError } from "./AppError";

export class ForbiddenError extends AppError {
  constructor(message?: string) {
    super(ApiErrorCodeEnum.FORBIDDEN, message);
  }
}
