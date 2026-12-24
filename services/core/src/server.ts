import { eventBus } from "@repo/backend/lib/events/eventBus";
import { logger } from "@repo/backend/lib/helpers/logger";
import { buildApp } from "./app";
import { env } from "./config/env";
import { healthRepository } from "./repositories/health.repository";

const SHUTDOWN_TIMEOUT_MS = 10_000;

const start = async () => {
  logger.level = env.LOG_LEVEL;
  if (!(await healthRepository.canConnect())) throw new Error("Database is unreachable");

  const server = buildApp().listen(env.PORT, (error) => {
    if (!error) return logger.info("API listening", { port: env.PORT });
    logger.error("Startup failed", { error });
    process.exit(1);
  });

  const shutdown = (signal: string) => {
    logger.info("Shutting down", { signal });
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    server.close(() => {
      void eventBus
        .idle()
        .then(healthRepository.close)
        .then(() => process.exit(0));
    });
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
};

start().catch((error: unknown) => {
  logger.error("Startup failed", { error });
  process.exitCode = 1;
});
