import { UserRoleEnum } from "@repo/types/src/schema/user";
import type { IAuthClient } from "./auth";

const STORAGE_KEY = "dev-token";

const encode = (value: object) =>
  btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

/** Local work only. The API refuses these tokens in production. */
export const createDevAuthClient = (): IAuthClient => ({
  getToken: async () => sessionStorage.getItem(STORAGE_KEY),
  signIn: async ({ role = UserRoleEnum.MEMBER } = {}) => {
    const name = `Dev ${role}`;
    const principal = { externalId: `dev-${role}`, email: `${role}@example.com`, name, roles: [role] };
    sessionStorage.setItem(STORAGE_KEY, encode(principal));
  },
  signOut: async () => sessionStorage.removeItem(STORAGE_KEY),
});
