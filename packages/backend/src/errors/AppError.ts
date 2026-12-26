import { type ApiErrorCodeEnum, ERROR_HTTP_STATUS, ERROR_MESSAGE } from "@repo/types/lib/errors";

export interface IAppErrorOptions {
  details?: string[];
  validationErrors?: Record<string, string[]>;
  /** What really happened. Logged, never sent. */
  cause?: unknown;
}

export class AppError extends Error {
  /** Checked instead of `instanceof`, which breaks if a test runner loads this package twice. */
  public readonly isAppError = true as const;
  public readonly statusCode: number;
  public readonly details: string[];
  public readonly validationErrors?: Record<string, string[]>;

  constructor(
    public readonly code: ApiErrorCodeEnum,
    message: string = ERROR_MESSAGE[code],
    options: IAppErrorOptions = {},
  ) {
    super(message, { cause: options.cause });
    this.name = new.target.name;
    this.statusCode = ERROR_HTTP_STATUS[code];
    this.details = options.details ?? [];
    this.validationErrors = options.validationErrors;
  }
}

export const isAppError = (error: unknown): error is AppError =>
  typeof error === "object" && error !== null && (error as AppError).isAppError === true;
