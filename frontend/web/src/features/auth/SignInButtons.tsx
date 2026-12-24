import { UserRoleEnum } from "@repo/types/src/schema/user";
import { Button } from "@repo/ui/primitives/button";
import { authClient, isDevAuth, type ISignInOptions } from "@/lib/auth";
import { showError } from "@/lib/showError";

export interface ISignInButtonsProps extends Pick<ISignInOptions, "keepPage"> {
  onSignedIn: () => void;
}

export const SignInButtons = ({ keepPage, onSignedIn }: ISignInButtonsProps) => {
  const signIn = (role?: UserRoleEnum) =>
    void authClient.signIn({ role, keepPage }).then(onSignedIn, showError);

  if (!isDevAuth) return <Button onClick={() => signIn()}>Continue with Microsoft</Button>;
  return (
    <div className="grid gap-2">
      {Object.values(UserRoleEnum).map((role) => (
        <Button key={role} variant="outline" onClick={() => signIn(role)}>
          Continue as {role}
        </Button>
      ))}
    </div>
  );
};
