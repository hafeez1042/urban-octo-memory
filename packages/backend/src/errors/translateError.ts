import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { AppError, isAppError } from "./AppError";

interface IExternalError {
  name?: string;
  type?: string;
  status?: number;
  original?: { code?: string };
}

const CONFLICT_NAMES = new Set([
  "SequelizeUniqueConstraintError",
  "SequelizeForeignKeyConstraintError",
]);
const HTTP_CLIENT_ERROR = 400;
const HTTP_SERVER_ERROR = 500;
/** Postgres: bad text representation, bad datetime, numeric overflow, text too long. */
const BAD_INPUT_SQLSTATES = new Set(["22P02", "22007", "22008", "22003", "22001"]);

const translateDatabaseError = (name: string, sqlState = ""): ApiErrorCodeEnum | null => {
  if (CONFLICT_NAMES.has(name)) return ApiErrorCodeEnum.CONFLICT;
  if (/^Sequelize(Connection|Host)/.test(name)) return ApiErrorCodeEnum.DATABASE_UNAVAILABLE;
  return BAD_INPUT_SQLSTATES.has(sqlState) ? ApiErrorCodeEnum.BAD_REQUEST : null;
};

const translateHttpError = (type = "", status = 0): ApiErrorCodeEnum | null => {
  if (type === "entity.too.large") return ApiErrorCodeEnum.PAYLOAD_TOO_LARGE;
  const isClientError = status >= HTTP_CLIENT_ERROR && status < HTTP_SERVER_ERROR;
  return isClientError ? ApiErrorCodeEnum.BAD_REQUEST : null;
};

/** Maps library errors to safe ones. Driver messages never reach the client. */
export const translateError = (error: unknown): AppError | null => {
  if (isAppError(error)) return error;
  if (typeof error !== "object" || error === null) return null;

  const { name = "", type, status, original } = error as IExternalError;
  const code = name.startsWith("Sequelize")
    ? translateDatabaseError(name, original?.code)
    : translateHttpError(type, status);
  return code && new AppError(code);
};
