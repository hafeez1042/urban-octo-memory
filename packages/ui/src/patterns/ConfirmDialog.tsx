import { useReturnFocus } from "../lib/returnFocus";
import { Button } from "../primitives/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../primitives/alert-dialog";

export interface IConfirmDialogProps {
  open: boolean;
  /** Names the item: "Delete “Q3 report”?" */
  title: string;
  /** What is lost. */
  description: string;
  confirmLabel: string;
  pendingLabel: string;
  isPending: boolean;
  /** Close it once that has worked, so a failure can be tried again and nothing is sent twice. */
  onConfirm: () => void;
  onClose: () => void;
}

/** Once confirmed it stays until there is an answer: cancelling could no longer stop it. */
export const ConfirmDialog = (props: IConfirmDialogProps) => (
  <AlertDialog open={props.open} onOpenChange={(open) => !open && !props.isPending && props.onClose()}>
    <AlertDialogContent {...useReturnFocus()}>
      <AlertDialogHeader>
        <AlertDialogTitle className="wrap-anywhere">{props.title}</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">{props.description}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={props.isPending}>Cancel</AlertDialogCancel>
        <Button variant="destructive" disabled={props.isPending} onClick={props.onConfirm}>
          {props.isPending ? props.pendingLabel : props.confirmLabel}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
