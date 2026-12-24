import type { IActor } from "@repo/types/src/schema/user";
import { authClient } from "@/lib/auth";
import { http } from "@/lib/http";

export const sessionService = {
  /** `null` means signed out, which is a normal state and not an error. */
  getActor: async (): Promise<IActor | null> => {
    if (!(await authClient.getToken())) return null;
    return (await http<IActor>("/me")).data ?? null;
  },
};
