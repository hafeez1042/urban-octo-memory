import type { UserRoleEnum } from "@repo/types/src/schema/user";
import { createDevAuthClient } from "./devAuth";
import { createEntraAuthClient } from "./entraAuth";

export interface IAuthClient {
  /** `null` when signed out. */
  getToken: () => Promise<string | null>;
  /** `role` applies to the local role picker only. */
  signIn: (role?: UserRoleEnum) => Promise<void>;
  signOut: () => Promise<void>;
}

export const isDevAuth = import.meta.env.VITE_AUTH_MODE === "dev";

export const authClient: IAuthClient = isDevAuth ? createDevAuthClient() : createEntraAuthClient();
