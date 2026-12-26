import { useReturnFocus } from "@repo/ui/lib/returnFocus";
import { Dialog, DialogContent, DialogTitle } from "@repo/ui/primitives/dialog";
import { SignInButtons, type ISignInButtonsProps } from "./SignInButtons";

/** Over the open page once the session has ended. It cannot be closed: nothing would work behind it. */
export const SignInDialog = ({ onSignedIn }: Pick<ISignInButtonsProps, "onSignedIn">) => (
  <Dialog open>
    <DialogContent aria-describedby={undefined} className="sm:max-w-sm" {...useReturnFocus()}>
      <DialogTitle>Your session has ended</DialogTitle>
      <SignInButtons keepPage onSignedIn={onSignedIn} />
    </DialogContent>
  </Dialog>
);
