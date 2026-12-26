import type { FormEvent, ReactNode } from "react";
import { useReturnFocus } from "../lib/returnFocus";
import { Button } from "../primitives/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTitle } from "../primitives/dialog";

export interface IFormDialogProps {
  open: boolean;
  title: string;
  submitLabel: string;
  pendingLabel: string;
  isPending: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
  /** One or two `FormField`s. More belongs on a form page. */
  children: ReactNode;
}

/** While it saves it stays open: closing it would look as if nothing was saved. */
export const FormDialog = (props: IFormDialogProps) => (
  <Dialog open={props.open} onOpenChange={(open) => !open && !props.isPending && props.onClose()}>
    <DialogContent aria-describedby={undefined} {...useReturnFocus()}>
      <DialogTitle>{props.title}</DialogTitle>
      <form onSubmit={props.onSubmit} className="space-y-6">
        {props.children}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={props.isPending}>
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={props.isPending}>
            {props.isPending ? props.pendingLabel : props.submitLabel}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
);
