import * as winston from "winston";
import { requestContext } from "../context/requestContext";

const SENSITIVE_KEY = /authorization|password|secret|token|cookie|api_?key/i;

const addContext = winston.format((info) => {
  info.requestId ??= requestContext.requestId();
  info.actorId ??= requestContext.actorId() ?? undefined;
  for (const key of Object.keys(info)) {
    if (SENSITIVE_KEY.test(key)) info[key] = "[redacted]";
    else if (info[key] instanceof Error) info[key] = info[key].stack;
  }
  return info;
});

/** JSON lines: values are escaped, so user input cannot forge a log entry. */
export const logger = winston.createLogger({
  level: "info",
  format: winston.format.combine(addContext(), winston.format.timestamp(), winston.format.json()),
  transports: [new winston.transports.Console()],
});
