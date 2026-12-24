import type { UserRoleEnum } from "@repo/types/src/schema/user";
import { createDevAuthClient } from "./devAuth";
import { createEntraAuthClient } from "./entraAuth";

export interface ISignInOptions {
  /** For the local role picker only. */
  role?: UserRoleEnum;
  /** Signs in beside the page, which stays open with everything that was typed in it. */
  keepPage?: boolean;
}

export interface IAuthClient {
  /** `null` when signed out. */
  getToken: () => Promise<string | null>;
  signIn: (options?: ISignInOptions) => Promise<void>;
  signOut: () => Promise<void>;
}

export const isDevAuth = import.meta.env.VITE_AUTH_MODE === "dev";

export const authClient: IAuthClient = isDevAuth ? createDevAuthClient() : createEntraAuthClient();
