import cors from "cors";
import express from "express";
import helmet from "helmet";
import { errorHandler } from "@repo/backend/lib/middleware/errorHandler";
import { notFoundMiddleware } from "@repo/backend/lib/middleware/notFound.middleware";
import { requestContextMiddleware } from "@repo/backend/lib/middleware/requestContext.middleware";
import { requestLogMiddleware } from "@repo/backend/lib/middleware/requestLog.middleware";
import { env } from "./config/env";
import { routes } from "./routes";
import { registerSubscribers } from "./subscribers";

const BODY_LIMIT = "100kb";

export const buildApp = (): express.Application => {
  registerSubscribers();
  const app = express();
  app.set("trust proxy", env.TRUST_PROXY_HOPS);

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, exposedHeaders: ["X-Request-Id"] }));
  app.use(requestContextMiddleware);
  app.use(requestLogMiddleware);
  app.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: BODY_LIMIT }));
  app.use("/api/v1", routes);
  app.use(notFoundMiddleware);
  app.use(errorHandler);

  return app;
};
