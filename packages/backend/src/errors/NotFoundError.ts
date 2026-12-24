import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { AppError } from "./AppError";

export class NotFoundError extends AppError {
  constructor(message?: string) {
    super(ApiErrorCodeEnum.NOT_FOUND, message);
  }
}
