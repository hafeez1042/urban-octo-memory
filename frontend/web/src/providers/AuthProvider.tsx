import { createContext, useContext, type ReactNode } from "react";
import type { IActor, PermissionEnum } from "@repo/types/src/schema/user";
import { DataState } from "@repo/ui/patterns/DataState";
import { Button } from "@repo/ui/primitives/button";
import { SignInPage } from "@/features/auth/SignInPage";
import { queryClient } from "@/hooks/queryClient";
import { authClient } from "@/lib/auth";
import { showError } from "@/lib/showError";
import { useGetSession } from "@/queries/useGetSession";

interface IAuthContext {
  actor: IActor;
  can: (permission: PermissionEnum) => boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<IAuthContext | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const { data: actor, isLoading, error, retry } = useGetSession();
  /** Nothing that one person saw may be left for the next. */
  const startOver = () => {
    queryClient.clear();
    retry();
  };
  const signOut = () => authClient.signOut().then(startOver, showError);

  if (actor === null) return <SignInPage onSignedIn={startOver} />;
  if (!actor) {
    return (
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-8">
        <DataState isLoading={isLoading} error={error} onRetry={retry}>
          {null}
        </DataState>
        {error && (
          <div className="flex justify-center">
            <Button variant="ghost" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        )}
      </main>
    );
  }

  const can = (permission: PermissionEnum) => actor.permissions.includes(permission);
  return <AuthContext.Provider value={{ actor, can, signOut }}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
