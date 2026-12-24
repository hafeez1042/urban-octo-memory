import { Button } from "@repo/ui/primitives/button";
import { Textarea } from "@repo/ui/primitives/textarea";
import { useState, type FormEvent, type KeyboardEvent } from "react";

export interface IComposerProps {
  label: string;
  submitLabel: string;
  isPending: boolean;
  /** Allows sending nothing, e.g. to simply try again. */
  allowEmpty?: boolean;
  onSubmit: (text: string) => Promise<unknown>;
}

/** Enter sends, Shift+Enter starts a new line. */
export const Composer = ({ label, submitLabel, isPending, allowEmpty = false, onSubmit }: IComposerProps) => {
  const [text, setText] = useState("");
  const isBlocked = isPending || (!allowEmpty && text.trim() === "");

  const send = async (event: FormEvent | KeyboardEvent) => {
    event.preventDefault();
    if (isBlocked) return;
    await onSubmit(text.trim()).then(
      () => setText(""),
      () => undefined,
    );
  };

  return (
    <form onSubmit={(event) => void send(event)} className="flex items-end gap-2">
      <Textarea
        aria-label={label}
        placeholder={label}
        className="max-h-60 min-h-16"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) void send(event);
        }}
      />
      <Button type="submit" disabled={isBlocked}>
        {submitLabel}
      </Button>
    </form>
  );
};
