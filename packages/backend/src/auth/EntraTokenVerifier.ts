import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { AppError } from "../errors/AppError";
import type { IPrincipal, ITokenVerifier } from "./ITokenVerifier";

export interface IEntraOptions {
  tenantId: string;
  audience: string;
  /** Replaced in tests with a local key set. */
  keys?: JWTVerifyGetKey;
}

const LOGIN_HOST = "https://login.microsoftonline.com";
const CLOCK_TOLERANCE_SECONDS = 60;
/** The width of `users.name`; a display name in Entra can be longer. */
const MAX_NAME = 200;

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** A token with an unknown key is a bad token. Keys that cannot be loaded are not the caller's fault. */
const failAsUnavailable =
  (keys: JWTVerifyGetKey): JWTVerifyGetKey =>
  async (header, token) => {
    try {
      return await keys(header, token);
    } catch (cause) {
      if (cause instanceof errors.JWKSNoMatchingKey || cause instanceof errors.JWKSMultipleMatchingKeys) {
        throw cause;
      }
      throw new AppError(ApiErrorCodeEnum.SERVICE_UNAVAILABLE, undefined, { cause });
    }
  };

export class EntraTokenVerifier implements ITokenVerifier {
  private readonly keys: JWTVerifyGetKey;
  private readonly issuer: string;

  constructor(private readonly options: IEntraOptions) {
    this.issuer = `${LOGIN_HOST}/${options.tenantId}/v2.0`;
    this.keys = failAsUnavailable(
      options.keys ??
        createRemoteJWKSet(new URL(`${LOGIN_HOST}/${options.tenantId}/discovery/v2.0/keys`)),
    );
  }

  verify = async (token: string): Promise<IPrincipal> => {
    const { payload } = await jwtVerify(token, this.keys, {
      issuer: this.issuer,
      audience: this.options.audience,
      algorithms: ["RS256"],
      // Without `scp` the token belongs to a program, not to a person.
      requiredClaims: ["exp", "oid", "scp"],
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
    });
    return this.toPrincipal(payload);
  };

  private toPrincipal = (payload: JWTPayload): IPrincipal => ({
    externalId: text(payload.oid),
    email: text(payload.preferred_username) || text(payload.email),
    name: (text(payload.name) || text(payload.preferred_username)).slice(0, MAX_NAME),
    roles: Array.isArray(payload.roles) ? payload.roles.map(text) : [],
  });
}
