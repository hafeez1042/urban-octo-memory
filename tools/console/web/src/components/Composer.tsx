import { Button } from "@ui/primitives/button";
import { Textarea } from "@ui/primitives/textarea";
import { useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";

export interface IComposerProps {
  label: string;
  submitLabel: string;
  isPending: boolean;
  /** Allows sending nothing, e.g. to simply try again. */
  isOptional?: boolean;
  /** When the page has another primary button. */
  isSecondary?: boolean;
  /** When typing is what the page is for. */
  startsFocused?: boolean;
  onSubmit: (text: string) => Promise<unknown>;
}

/** Enter sends, Shift+Enter starts a new line. */
export const Composer = (props: IComposerProps) => {
  const {
    label,
    submitLabel,
    isPending,
    isOptional = false,
    isSecondary = false,
    startsFocused,
    onSubmit,
  } = props;
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (startsFocused) field.current?.focus({ preventScroll: true });
  }, [startsFocused]);

  const send = (event: SyntheticEvent) => {
    event.preventDefault();
    if (isPending) return;
    const sent = text.trim();
    if (!isOptional && sent === "") {
      field.current?.focus();
      return;
    }
    setText("");
    // Not accepted: it comes back, before what was typed in the meantime.
    onSubmit(sent).catch(() => setText((typed) => [sent, typed].filter(Boolean).join("\n")));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) send(event);
  };

  return (
    <form onSubmit={send} className="flex items-end gap-2">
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
