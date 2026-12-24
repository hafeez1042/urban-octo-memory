import { Button } from "@repo/ui/primitives/button";
import { Textarea } from "@repo/ui/primitives/textarea";
import { useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";

export interface IComposerProps {
  label: string;
  submitLabel: string;
  isPending: boolean;
  /** Allows sending nothing, e.g. to simply try again. */
  isOptional?: boolean;
  /** When the page has another primary button. */
  isSecondary?: boolean;
  onSubmit: (text: string) => Promise<unknown>;
}

/** Enter sends, Shift+Enter starts a new line. The text stays until it was accepted. */
export const Composer = (props: IComposerProps) => {
  const { label, submitLabel, isPending, isOptional = false, isSecondary = false, onSubmit } = props;
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);

  const send = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (isPending) return;
    if (!isOptional && text.trim() === "") {
      field.current?.focus();
      return;
    }
    await onSubmit(text.trim()).then(
      () => setText(""),
      () => undefined,
    );
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) void send(event);
  };

  return (
    <form onSubmit={(event) => void send(event)} className="flex items-end gap-2">
      <Textarea
        ref={field}
        rows={1}
        aria-label={label}
        placeholder={label}
        className="max-h-60 min-h-9 py-[5px] supports-[field-sizing:content]:resize-none md:py-[7px]"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <Button type="submit" variant={isSecondary ? "outline" : "default"} disabled={isPending}>
        {submitLabel}
      </Button>
    </form>
  );
};
