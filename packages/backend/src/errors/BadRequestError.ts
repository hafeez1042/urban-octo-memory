import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { AppError } from "./AppError";

export class BadRequestError extends AppError {
  constructor(message?: string) {
    super(ApiErrorCodeEnum.BAD_REQUEST, message);
  }
}
