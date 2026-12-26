import { SignInButtons, type ISignInButtonsProps } from "./SignInButtons";

export const SignInPage = ({ onSignedIn }: Pick<ISignInButtonsProps, "onSignedIn">) => (
  <main className="mx-auto flex min-h-dvh max-w-xs flex-col justify-center gap-6 px-4">
    <h1 className="text-center text-2xl font-semibold tracking-tight">Sign in</h1>
    <SignInButtons onSignedIn={onSignedIn} />
  </main>
);
