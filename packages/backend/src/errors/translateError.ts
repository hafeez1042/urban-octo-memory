import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { AppError, isAppError } from "./AppError";

interface IExternalError {
  name?: string;
  type?: string;
  status?: number;
  /** Set by http-errors, so by body-parser; an outgoing call that failed with 401 lacks it. */
  expose?: boolean;
  original?: { code?: string };
}

const CONFLICT_NAMES = new Set([
  "SequelizeUniqueConstraintError",
  "SequelizeForeignKeyConstraintError",
  "SequelizeExclusionConstraintError",
]);
const HTTP_CLIENT_ERROR = 400;
const HTTP_SERVER_ERROR = 500;
/** Postgres: bad text representation, bad character, bad datetime, numeric overflow, text too long. */
const BAD_INPUT_SQLSTATES = new Set(["22P02", "22P05", "22007", "22008", "22003", "22001"]);
/**
 * Trying again may help: connection lost (no code or class 08), deadlock (class 40), statement
 * cancelled or server shutting down (class 57).
 */
const UNAVAILABLE_SQLSTATE = /^(08|40|57|$)/;

const translateDatabaseError = (name: string, sqlState = ""): ApiErrorCodeEnum | null => {
  if (CONFLICT_NAMES.has(name)) return ApiErrorCodeEnum.CONFLICT;
  if (/^Sequelize(Connection|Host)/.test(name)) return ApiErrorCodeEnum.SERVICE_UNAVAILABLE;
  if (name === "SequelizeDatabaseError" && UNAVAILABLE_SQLSTATE.test(sqlState)) {
    return ApiErrorCodeEnum.SERVICE_UNAVAILABLE;
  }
  return BAD_INPUT_SQLSTATES.has(sqlState) ? ApiErrorCodeEnum.BAD_REQUEST : null;
};

const translateHttpError = (type = "", status = 0, isRequestError = false): ApiErrorCodeEnum | null => {
  if (type === "entity.too.large") return ApiErrorCodeEnum.PAYLOAD_TOO_LARGE;
  const isClientError = isRequestError && status >= HTTP_CLIENT_ERROR && status < HTTP_SERVER_ERROR;
  return isClientError ? ApiErrorCodeEnum.BAD_REQUEST : null;
};

export const isDatabaseError = (error: unknown): boolean =>
  Boolean((error as IExternalError | null)?.name?.startsWith("Sequelize"));

/** Maps library errors to safe ones. Driver messages never reach the client. */
export const translateError = (error: unknown): AppError | null => {
  if (isAppError(error)) return error;
  if (typeof error !== "object" || error === null) return null;

  const { name = "", type, status, expose, original } = error as IExternalError;
  const code = isDatabaseError(error)
    ? translateDatabaseError(name, original?.code)
    : translateHttpError(type, status, expose || name === "URIError");
  return code && new AppError(code);
};
