import type { IPrincipal } from "@repo/backend/lib/auth/ITokenVerifier";
import { isAppError } from "@repo/backend/lib/errors/AppError";
import { ForbiddenError } from "@repo/backend/lib/errors/ForbiddenError";
import { translateError } from "@repo/backend/lib/errors/translateError";
import { logger } from "@repo/backend/lib/helpers/logger";
import { BaseServices } from "@repo/backend/lib/services/BaseServices";
import { ApiErrorCodeEnum } from "@repo/types/lib/errors";
import { type IActor, type IUser, ROLE_PERMISSIONS, UserRoleEnum } from "@repo/types/lib/schema/user";
import { userRepository } from "../repositories/user.repository";

/** Most to least privileged; a token with no known role gets the last one. */
const ROLE_ORDER = [UserRoleEnum.ADMIN, UserRoleEnum.MEMBER, UserRoleEnum.VIEWER] as const;

const resolveRole = (roles: string[]) =>
  ROLE_ORDER.find((role) => roles.some((name) => name.toLowerCase() === role)) ?? UserRoleEnum.VIEWER;

export class UserService extends BaseServices<IUser> {
  constructor() {
    super(userRepository, { eventPrefix: "user" });
  }

  /**
   * Runs on every request, so disabling a user takes effect at once. The role comes from the token:
   * a role changed in Entra takes effect with the next token, about an hour later.
   */
  resolveActor = async (principal: IPrincipal): Promise<IActor> => {
    const profile = {
      email: principal.email,
      name: principal.name,
      role: resolveRole(principal.roles),
    };
    let user =
      (await userRepository.findByExternalId(principal.externalId)) ??
      (await this.provision({ ...profile, external_id: principal.externalId }));
    if (!user.is_active || user.deleted_at) {
      logger.warn("Disabled user refused", { userId: user.id });
      throw new ForbiddenError();
    }

    const isCurrent =
      user.email === profile.email && user.name === profile.name && user.role === profile.role;
    if (!isCurrent) user = await this.update(user.id, profile);
    const { id, name, email, role } = user;
    return { id, name, email, role, permissions: ROLE_PERMISSIONS[role] };
  };

  /** Parallel first requests race to insert; the loser reads the winner's row. */
  private provision = async (data: Partial<IUser> & { external_id: string }): Promise<IUser> => {
    try {
      return await this.create(data);
    } catch (error) {
      const translated = isAppError(error) ? error : translateError(error);
      if (translated?.code !== ApiErrorCodeEnum.CONFLICT) throw error;
      const existing = await userRepository.findByExternalId(data.external_id);
      if (!existing) throw error;
      return existing;
    }
  };
}

export const userService = new UserService();
