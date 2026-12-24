import * as winston from "winston";
import { requestContext } from "../context/requestContext";

const SENSITIVE_KEY = /authorization|password|secret|token|cookie|api_?key/i;
/** `postgres://user:password@host`, as drivers put it in their messages. */
const PASSWORD_IN_URL = /(:\/\/[^:/@\s]*:)[^@\s]+@/g;

const MAX_DEPTH = 5;
const MAX_CAUSES = 5;

interface IErrorWithCauses extends Error {
  /** Sequelize: the driver's error. It names the constraint that refused a row. */
  original?: unknown;
  /** Several errors in one, such as the bad rows of an import. */
  errors?: unknown;
}

/** Sequelize replaces the stack of a database error, so the stack alone loses name and message. */
const describe = (error: IErrorWithCauses, depth = 1): string => {
  const { name, message, stack = "", cause, original, errors } = error;
  const text = message && stack.includes(message) ? stack : `${name}: ${message}\n${stack}`;
  const causes = [cause, original, errors]
    .flat()
    .filter((inner) => inner instanceof Error)
    .filter((inner) => !inner.message || !text.includes(inner.message));
  if (causes.length === 0 || depth === MAX_DEPTH) return text;
  const shown = causes.slice(0, MAX_CAUSES).map((inner) => `Caused by: ${describe(inner, depth + 1)}`);
  const hidden = causes.length - shown.length;
  return [text, ...shown, ...(hidden > 0 ? [`and ${hidden} more`] : [])].join("\n");
};

/** Runs for every value at every depth. */
const toLoggable = (key: string, value: unknown) => {
  if (SENSITIVE_KEY.test(key)) return "[redacted]";
  if (typeof value === "bigint") return value.toString();
  const readable = value instanceof Error ? describe(value) : value;
  return typeof readable === "string" ? readable.replace(PASSWORD_IN_URL, "$1[redacted]@") : readable;
};

const addContext = winston.format((info) => {
  info.requestId ??= requestContext.requestId();
  info.actorId ??= requestContext.actorId() ?? undefined;
  return info;
});

/** JSON lines: values are escaped, so user input cannot forge a log entry. */
export const logger = winston.createLogger({
  level: "info",
  format: winston.format.combine(
    addContext(),
    winston.format.timestamp(),
    winston.format.json({ replacer: toLoggable }),
  ),
  transports: [new winston.transports.Console()],
});
