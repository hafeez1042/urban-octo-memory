import { eventBus } from "@repo/backend/lib/events/eventBus";
import { logToFiles } from "@repo/backend/lib/helpers/logFiles";
import { logger } from "@repo/backend/lib/helpers/logger";
import { buildApp } from "./app";
import { env } from "./config/env";
import { healthRepository } from "./repositories/health.repository";

const SHUTDOWN_TIMEOUT_MS = 10_000;

logger.level = env.LOG_LEVEL;
const closeLogFiles = logToFiles({ folder: env.LOG_DIR, keepDays: env.LOG_KEEP_DAYS });

const exit = async (code: number) => {
  await closeLogFiles();
  process.exit(code);
};

const fail = (message: string, error: unknown) => {
  logger.error(message, { error });
  void exit(1);
};
// Also for a promise nobody waits for. Nobody knows what state it left behind, so the API starts again.
process.on("uncaughtException", (error) => fail("Crashed", error));

const start = async () => {
  if (!(await healthRepository.canConnect())) throw new Error("Database is unreachable");

  const server = buildApp().listen(env.PORT, (error) => {
    if (!error) return logger.info("API listening", { port: env.PORT });
    fail("Startup failed", error);
  });

  const shutdown = (signal: string) => {
    logger.info("Shutting down", { signal });
    setTimeout(() => void exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    server.close(() => {
      void eventBus
        .idle()
        .then(healthRepository.close)
        .then(() => exit(0));
    });
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
};

start().catch((error: unknown) => fail("Startup failed", error));
