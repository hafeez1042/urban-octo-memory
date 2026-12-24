import { z } from "zod";
import type { IPrincipal, ITokenVerifier } from "./ITokenVerifier";

const devPrincipalSchema = z
  .object({
    externalId: z.string().min(1).max(100),
    email: z.email(),
    name: z.string().min(1).max(200),
    roles: z.array(z.string()).max(10),
  })
  .strict();

/** Unsigned base64url principal for local work and tests. Never constructed in production. */
export class DevTokenVerifier implements ITokenVerifier {
  constructor(isProduction: boolean) {
    if (isProduction) throw new Error("DevTokenVerifier must not be used in production");
  }

  verify = async (token: string): Promise<IPrincipal> =>
    devPrincipalSchema.parse(JSON.parse(Buffer.from(token, "base64url").toString("utf8")));
}
