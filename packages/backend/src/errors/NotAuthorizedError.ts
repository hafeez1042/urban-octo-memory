import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { AppError } from "./AppError";

export class NotAuthorizedError extends AppError {
  constructor(message?: string) {
    super(ApiErrorCodeEnum.NOT_AUTHORIZED, message);
  }
}
