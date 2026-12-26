import { ApiErrorCodeEnum } from "@repo/types/src/errors";

export interface IApiErrorDetails {
  /** 0 when there was no answer. */
  status: number;
  code?: string;
  validationErrors?: Record<string, string[]>;
}

export class ApiError extends Error {
  static unreachable = () =>
    new ApiError("Can’t reach the server. Check your connection and try again.", { status: 0 });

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
