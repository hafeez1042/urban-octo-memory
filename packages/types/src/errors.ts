export enum ApiErrorCodeEnum {
  BAD_REQUEST = "bad_request",
  NOT_AUTHORIZED = "not_authorized",
  FORBIDDEN = "forbidden",
  NOT_FOUND = "not_found",
  CONFLICT = "conflict",
  VALIDATION_FAILED = "validation_failed",
  PAYLOAD_TOO_LARGE = "payload_too_large",
  RATE_LIMITED = "rate_limited",
  INTERNAL_ERROR = "internal_error",
  /** The database, or Microsoft's sign-in keys, cannot be reached. */
  SERVICE_UNAVAILABLE = "service_unavailable",
}

export const ERROR_HTTP_STATUS: Record<ApiErrorCodeEnum, number> = {
  [ApiErrorCodeEnum.BAD_REQUEST]: 400,
  [ApiErrorCodeEnum.NOT_AUTHORIZED]: 401,
  [ApiErrorCodeEnum.FORBIDDEN]: 403,
  [ApiErrorCodeEnum.NOT_FOUND]: 404,
  [ApiErrorCodeEnum.CONFLICT]: 409,
  [ApiErrorCodeEnum.VALIDATION_FAILED]: 422,
  [ApiErrorCodeEnum.PAYLOAD_TOO_LARGE]: 413,
  [ApiErrorCodeEnum.RATE_LIMITED]: 429,
  [ApiErrorCodeEnum.INTERNAL_ERROR]: 500,
  [ApiErrorCodeEnum.SERVICE_UNAVAILABLE]: 503,
};

export const ERROR_MESSAGE: Record<ApiErrorCodeEnum, string> = {
  [ApiErrorCodeEnum.BAD_REQUEST]: "The request is invalid.",
  [ApiErrorCodeEnum.NOT_AUTHORIZED]: "Authentication is required.",
  [ApiErrorCodeEnum.FORBIDDEN]: "You do not have permission to perform this action.",
  [ApiErrorCodeEnum.NOT_FOUND]: "The requested resource was not found.",
  [ApiErrorCodeEnum.CONFLICT]: "The request conflicts with the current state.",
  [ApiErrorCodeEnum.VALIDATION_FAILED]: "Some fields need attention.",
  [ApiErrorCodeEnum.PAYLOAD_TOO_LARGE]: "The request body exceeds the allowed size.",
  [ApiErrorCodeEnum.RATE_LIMITED]: "Too many requests. Try again shortly.",
  [ApiErrorCodeEnum.INTERNAL_ERROR]: "An unexpected error occurred.",
  [ApiErrorCodeEnum.SERVICE_UNAVAILABLE]: "The service is temporarily unavailable.",
};
