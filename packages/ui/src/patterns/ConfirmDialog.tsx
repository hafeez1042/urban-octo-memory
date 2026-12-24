import { useReturnFocus } from "../lib/returnFocus";
import {
  AlertDialog,
  AlertDialogAction,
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
  onConfirm: () => void;
  onClose: () => void;
}

export const ConfirmDialog = (props: IConfirmDialogProps) => (
  <AlertDialog open={props.open} onOpenChange={(open) => !open && props.onClose()}>
    <AlertDialogContent {...useReturnFocus()}>
      <AlertDialogHeader>
        <AlertDialogTitle className="break-words">{props.title}</AlertDialogTitle>
        <AlertDialogDescription>{props.description}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={props.onConfirm}>
          {props.confirmLabel}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
