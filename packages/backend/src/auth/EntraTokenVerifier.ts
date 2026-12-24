import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import type { IPrincipal, ITokenVerifier } from "./ITokenVerifier";

export interface IEntraOptions {
  tenantId: string;
  audience: string;
  /** Replaced in tests with a local key set. */
  keys?: JWTVerifyGetKey;
}

const LOGIN_HOST = "https://login.microsoftonline.com";
const CLOCK_TOLERANCE_SECONDS = 60;

const text = (value: unknown) => (typeof value === "string" ? value : "");

export class EntraTokenVerifier implements ITokenVerifier {
  private readonly keys: JWTVerifyGetKey;
  private readonly issuer: string;

  constructor(private readonly options: IEntraOptions) {
    this.issuer = `${LOGIN_HOST}/${options.tenantId}/v2.0`;
    this.keys =
      options.keys ??
      createRemoteJWKSet(new URL(`${LOGIN_HOST}/${options.tenantId}/discovery/v2.0/keys`));
  }

  verify = async (token: string): Promise<IPrincipal> => {
    const { payload } = await jwtVerify(token, this.keys, {
      issuer: this.issuer,
      audience: this.options.audience,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "oid"],
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
    });
    return this.toPrincipal(payload);
  };

  private toPrincipal = (payload: JWTPayload): IPrincipal => ({
    externalId: text(payload.oid),
    email: text(payload.preferred_username) || text(payload.email),
    name: text(payload.name) || text(payload.preferred_username),
    roles: Array.isArray(payload.roles) ? payload.roles.map(text) : [],
  });
}
