import { DevTokenVerifier } from "@repo/backend/lib/auth/DevTokenVerifier";
import { EntraTokenVerifier } from "@repo/backend/lib/auth/EntraTokenVerifier";
import { authenticate } from "@repo/backend/lib/middleware/authenticate.middleware";
import { env } from "../config/env";
import { userService } from "../services/user.service";

const createVerifier = () => {
  if (env.AUTH_MODE === "dev") return new DevTokenVerifier(env.NODE_ENV === "production");
  const { ENTRA_TENANT_ID: tenantId, ENTRA_AUDIENCE: audience } = env;
  if (!tenantId || !audience) throw new Error("Entra ID is not configured");
  return new EntraTokenVerifier({ tenantId, audience });
};

export const authenticateRequest = authenticate({
  verifier: createVerifier(),
  resolveActor: userService.resolveActor,
});
