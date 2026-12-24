import * as winston from "winston";
import { requestContext } from "../context/requestContext";

const SENSITIVE_KEY = /authorization|password|secret|token|cookie|api_?key/i;
/** `postgres://user:password@host`, as drivers put it in their messages. */
const PASSWORD_IN_URL = /(:\/\/[^:/@\s]*:)[^@\s]+@/g;

/** Sequelize replaces the stack of a database error, so the stack alone loses name and message. */
const describe = ({ name, message, stack = "", cause }: Error): string => {
  const text = message && stack.includes(message) ? stack : `${name}: ${message}\n${stack}`;
  return cause instanceof Error ? `${text}\nCaused by: ${describe(cause)}` : text;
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
