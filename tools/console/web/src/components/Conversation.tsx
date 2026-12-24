import { useEffect, useRef } from "react";
import type { IChat, IChatMessage } from "../../../shared/types.ts";
import { Markdown } from "./Markdown";
import { Steps } from "./Steps";

const Message = ({ message }: { message: IChatMessage }) =>
  message.role === "user" ? (
    <li className="ml-auto w-fit max-w-[80%] rounded-lg bg-muted px-4 py-2">
      <span className="sr-only">You</span>
      <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{message.text}</p>
    </li>
  ) : (
    <li className="min-w-0 space-y-3">
      <span className="sr-only">Claude</span>
      <Steps steps={message.steps} />
      <Markdown>{message.text}</Markdown>
    </li>
  );

/** How far from the end still counts as being there. */
const NEAR = 80;

/** Follows the conversation, except while the person reads further up. */
const useFollow = (chat: IChat) => {
  const end = useRef<HTMLDivElement>(null);
  const isAtEnd = useRef(true);
  const scroll = () => end.current?.scrollIntoView({ block: "end" });

  useEffect(() => {
    const onScroll = () => {
      const { scrollHeight, scrollTop, clientHeight } = document.documentElement;
      isAtEnd.current = scrollHeight - scrollTop - clientHeight < NEAR;
    };
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (isAtEnd.current) scroll();
  }, [chat]);
  // What the person just sent is always shown.
  useEffect(() => {
    if (chat.messages.at(-1)?.role === "user") scroll();
  }, [chat.messages]);
  return end;
};

export const Conversation = ({ chat }: { chat: IChat }) => {
  const end = useFollow(chat);

  return (
    <div className="space-y-6 pb-6">
      {chat.hasEarlier && (
        <p className="text-center text-sm text-muted-foreground">Earlier messages are not shown.</p>
      )}
      <ol aria-label="Messages" className="space-y-6">
        {chat.messages.map((message, index) => (
          <Message key={index} message={message} />
        ))}
      </ol>
      {chat.isRunning && (
        <p role="status" className="text-sm text-muted-foreground">
          Claude is working…
        </p>
      )}
      {chat.error && (
        <p role="alert" className="text-sm break-words text-destructive">
          {chat.error}
        </p>
      )}
      <div ref={end} className="scroll-mb-24" />
    </div>
  );
};
