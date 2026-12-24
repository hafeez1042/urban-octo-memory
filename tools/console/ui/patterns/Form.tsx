import { useId, type ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "../primitives/button";
import { Label } from "../primitives/label";

export interface IControlProps {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

export interface IFormFieldProps {
  label: string;
  optional?: boolean;
  /** Only when the label cannot carry the meaning alone. */
  hint?: string;
  error?: string;
  children: (control: IControlProps) => ReactNode;
}

/** Label above, message below, wired together for assistive technology. */
export const FormField = ({ label, optional, hint, error, children }: IFormFieldProps) => {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {optional && <span className="font-normal text-muted-foreground">(optional)</span>}
      </Label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": message ? messageId : undefined,
      })}
      {message && (
        <p
          id={messageId}
          role={error ? "alert" : undefined}
          className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
        >
          {message}
        </p>
      )}
    </div>
  );
};

export interface IFormActionsProps {
  submitLabel: string;
  pendingLabel: string;
  isPending: boolean;
  cancelTo: string;
}

export const FormActions = ({ submitLabel, pendingLabel, isPending, cancelTo }: IFormActionsProps) => (
  <div className="flex justify-end gap-2 border-t pt-4">
    <Button variant="ghost" asChild>
      <Link to={cancelTo}>Cancel</Link>
    </Button>
    <Button type="submit" disabled={isPending}>
      {isPending ? pendingLabel : submitLabel}
    </Button>
  </div>
);
