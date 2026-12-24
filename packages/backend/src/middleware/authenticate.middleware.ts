import type { RequestHandler } from "express";
import type { IActor } from "@repo/types/lib/schema/user";
import type { IPrincipal, ITokenVerifier } from "../auth/ITokenVerifier";
import { requestContext } from "../context/requestContext";
import { NotAuthorizedError } from "../errors/NotAuthorizedError";
import { logger } from "../helpers/logger";

export interface IAuthenticateOptions {
  verifier: ITokenVerifier;
  resolveActor: (principal: IPrincipal) => Promise<IActor>;
}

const BEARER = /^Bearer ([\w.~+/-]+=*)$/i;

export const authenticate = ({ verifier, resolveActor }: IAuthenticateOptions): RequestHandler =>
  async (req, _res, next) => {
    const token = BEARER.exec(req.header("authorization") ?? "")?.[1];
    if (!token) throw new NotAuthorizedError();

    const principal = await verifier.verify(token).catch((error: unknown) => {
      logger.warn("Rejected credential", { reason: error instanceof Error ? error.name : "unknown", ip: req.ip });
      throw new NotAuthorizedError();
    });
    requestContext.setActor(await resolveActor(principal));
    next();
  };
