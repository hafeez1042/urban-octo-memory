import { ApiErrorCodeEnum } from "@repo/types/src/errors";

export interface IApiErrorDetails {
  status: number;
  code?: string;
  validationErrors?: Record<string, string[]>;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly details: IApiErrorDetails,
  ) {
    super(message);
    this.name = "ApiError";
  }

  get isSignedOut() {
    return this.details.code === ApiErrorCodeEnum.NOT_AUTHORIZED;
  }

  get isNotFound() {
    return this.details.code === ApiErrorCodeEnum.NOT_FOUND;
  }
}
