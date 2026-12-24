import { createContext, useContext, type ReactNode } from "react";
import type { IActor, PermissionEnum } from "@repo/types/src/schema/user";
import { DataState } from "@repo/ui/patterns/DataState";
import { ApiError } from "@/errors/ApiError";
import { SignInPage } from "@/features/auth/SignInPage";
import { queryClient } from "@/hooks/queryClient";
import { authClient } from "@/lib/auth";
import { useGetSession } from "@/queries/useGetSession";

interface IAuthContext {
  actor: IActor;
  can: (permission: PermissionEnum) => boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<IAuthContext | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const { data: actor, isLoading, error, retry } = useGetSession();
  const isSignedOut = actor === null || (error instanceof ApiError && error.isSignedOut);
  if (isSignedOut) return <SignInPage onSignedIn={retry} />;
  if (!actor) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8">
        <DataState isLoading={isLoading} error={error} onRetry={retry}>
          {null}
        </DataState>
      </main>
    );
  }

  const signOut = async () => {
    await authClient.signOut();
    queryClient.clear();
    retry();
  };
  const can = (permission: PermissionEnum) => actor.permissions.includes(permission);
  return <AuthContext.Provider value={{ actor, can, signOut }}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
