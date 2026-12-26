import { afterEach, beforeEach } from "vitest";
import { logger } from "@repo/backend/lib/helpers/logger";

const MESSAGE = Symbol.for("message");

/** Collects the lines the API would write, for the tests of this file. */
export const useLogs = () => {
  const lines: string[] = [];
  const collect = (info: { [MESSAGE]?: string }) => void lines.push(info[MESSAGE] ?? "");
  beforeEach(() => {
    lines.length = 0;
    logger.on("data", collect);
    logger.silent = false;
    for (const transport of logger.transports) transport.silent = true;
  });
  afterEach(() => {
    logger.silent = true;
    logger.off("data", collect);
  });
  return {
    text: () => lines.join("\n"),
    entries: () => lines.map((line) => JSON.parse(line) as Record<string, unknown>),
  };
};
