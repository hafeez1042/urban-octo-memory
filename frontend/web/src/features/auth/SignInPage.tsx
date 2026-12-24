import { UserRoleEnum } from "@repo/types/src/schema/user";
import { Button } from "@repo/ui/primitives/button";
import { authClient, isDevAuth } from "@/lib/auth";
import { showError } from "@/lib/showError";

export interface ISignInPageProps {
  onSignedIn: () => void;
}

export const SignInPage = ({ onSignedIn }: ISignInPageProps) => {
  const signIn = (role?: UserRoleEnum) => authClient.signIn(role).then(onSignedIn, showError);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xs flex-col justify-center gap-6 px-4">
      <h1 className="text-center text-2xl font-semibold tracking-tight">Sign in</h1>
      {isDevAuth ? (
        <div className="grid gap-2">
          {Object.values(UserRoleEnum).map((role) => (
            <Button key={role} variant="outline" onClick={() => void signIn(role)}>
              Continue as {role}
            </Button>
          ))}
        </div>
      ) : (
        <Button onClick={() => void signIn()}>Continue with Microsoft</Button>
      )}
    </main>
  );
};
