import type { Request, RequestHandler } from "express";
import type { PermissionEnum } from "@repo/types/lib/schema/user";
import { requestContext } from "../context/requestContext";
import { ForbiddenError } from "../errors/ForbiddenError";
import { NotAuthorizedError } from "../errors/NotAuthorizedError";
import { logger } from "../helpers/logger";

type IRequirement = [PermissionEnum, ...PermissionEnum[]] | ((req: Request) => boolean | Promise<boolean>);

/** Requires every listed permission, or a predicate that returns true. Denies by default. */
export const authorizationMiddleware =
  (requirement: IRequirement): RequestHandler =>
  async (req, _res, next) => {
    if (!requestContext.actor()) throw new NotAuthorizedError();

    const allowed =
      typeof requirement === "function"
        ? await requirement(req)
        : requirement.length > 0 && requirement.every(requestContext.can);
    if (allowed !== true) {
      logger.warn("Access denied", { method: req.method, path: req.originalUrl.split("?")[0] });
      throw new ForbiddenError();
    }
    next();
  };
