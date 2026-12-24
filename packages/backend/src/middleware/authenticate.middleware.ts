import type { RequestHandler } from "express";
import type { IActor } from "@repo/types/lib/schema/user";
import type { IPrincipal, ITokenVerifier } from "../auth/ITokenVerifier";
import { requestContext } from "../context/requestContext";
import { isAppError } from "../errors/AppError";
import { NotAuthorizedError } from "../errors/NotAuthorizedError";
import { logger } from "../helpers/logger";

export interface IAuthenticateOptions {
  verifier: ITokenVerifier;
  resolveActor: (principal: IPrincipal) => Promise<IActor>;
}

const BEARER = /^Bearer ([\w.~+/-]+=*)$/i;

/** jose says which check failed (`code`) and for which claim. Without that, a wrong setting is hard to find. */
const reasonOf = (error: unknown) => {
  const { name, code, claim } = (error ?? {}) as { name?: string; code?: string; claim?: string };
  return { reason: code ?? name ?? "unknown", claim };
};

export const authenticate =
  ({ verifier, resolveActor }: IAuthenticateOptions): RequestHandler =>
  async (req, _res, next) => {
    const token = BEARER.exec(req.header("authorization") ?? "")?.[1];
    if (!token) throw new NotAuthorizedError();

    const principal = await verifier.verify(token).catch((error: unknown) => {
      if (isAppError(error)) throw error;
      logger.warn("Rejected credential", { ...reasonOf(error), ip: req.ip });
      throw new NotAuthorizedError();
    });
    requestContext.setActor(await resolveActor(principal));
    next();
  };
