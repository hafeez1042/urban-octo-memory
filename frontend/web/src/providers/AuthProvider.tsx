import { createContext, useContext, useState, type ReactNode } from "react";
import type { IActor, PermissionEnum } from "@repo/types/src/schema/user";
import { DataState } from "@repo/ui/patterns/DataState";
import { Button } from "@repo/ui/primitives/button";
import { SignInDialog } from "@/features/auth/SignInDialog";
import { SignInPage } from "@/features/auth/SignInPage";
import { queryClient } from "@/hooks/queryClient";
import { authClient } from "@/lib/auth";
import { showError } from "@/lib/showError";
import { reloadSession, useGetSession } from "@/queries/useGetSession";

interface IAuthContext {
  actor: IActor;
  can: (permission: PermissionEnum) => boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<IAuthContext | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const { data: actor, isLoading, error, retry } = useGetSession();
  /** Whose page is open. When the session ends it stays open, with everything they typed. */
  const [person, setPerson] = useState<IActor>();
  const isSamePerson = !person || person.id === actor?.id;
  if (actor && isSamePerson && actor !== person) setPerson(actor);

  /** Nothing that one person saw may be left for the next. */
  const startOver = () => {
    setPerson(undefined);
    queryClient.clear();
    retry();
  };
  const signOut = () => authClient.signOut().then(startOver, showError);
  /** The session first: somebody else may have signed in, and may not see this page. */
  const goOn = async () => {
    const next = await reloadSession();
    if (next?.id === person?.id) await queryClient.invalidateQueries();
    else if (next) startOver();
  };

  if (!person && actor === null) return <SignInPage onSignedIn={startOver} />;
  if (!person) {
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

  const can = (permission: PermissionEnum) => person.permissions.includes(permission);
  return (
    <AuthContext.Provider key={person.id} value={{ actor: person, can, signOut }}>
      {children}
      {actor === null && <SignInDialog onSignedIn={() => void goOn().catch(showError)} />}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
