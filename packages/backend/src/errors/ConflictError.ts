import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { AppError } from "./AppError";

export class ConflictError extends AppError {
  constructor(message?: string) {
    super(ApiErrorCodeEnum.CONFLICT, message);
  }
}
