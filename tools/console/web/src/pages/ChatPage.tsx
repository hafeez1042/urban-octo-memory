import { cn } from "@repo/ui/lib/utils";
import { DataState } from "@repo/ui/patterns/DataState";
import { PageHeader } from "@repo/ui/patterns/PageHeader";
import { Button } from "@repo/ui/primitives/button";
import { useEffect, useRef } from "react";
import { useNavigate, useParams } from "react-router";
import type { IChatMessage } from "../../../shared/types.ts";
import { useSendMessage, useStopChat } from "../api/mutations";
import { useChat } from "../api/queries";
import { Composer } from "../components/Composer";

const Message = ({ message }: { message: IChatMessage }) => (
  <li className={cn("min-w-0", message.role === "user" && "ml-auto max-w-[80%] rounded-lg bg-muted px-4 py-2")}>
    <span className="sr-only">{message.role === "user" ? "You" : "Claude"}</span>
    {message.text && <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{message.text}</p>}
    {message.tools.length > 0 && (
      <details className="mt-1 text-xs text-muted-foreground">
        <summary className="cursor-pointer">
          {message.tools.length} {message.tools.length === 1 ? "step" : "steps"}
        </summary>
        <ul className="mt-1 space-y-1 font-mono">
          {message.tools.map((tool, index) => (
            <li key={index} className="truncate">
              {tool}
            </li>
          ))}
        </ul>
      </details>
    )}
  </li>
);

export const ChatPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: chat, isLoading, error, refetch } = useChat(id);
  const send = useSendMessage(id);
  const stop = useStopChat(id);
  const end = useRef<HTMLDivElement>(null);
  const messages = chat?.messages ?? [];

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const submit = async (text: string) => {
    const { id: chatId } = await send.mutateAsync(text);
    if (!id) await navigate(`/chats/${chatId}`, { replace: true });
  };

  return (
    <>
      <PageHeader
        title={chat?.title ?? "New chat"}
        back={{ to: "/chats", label: "Chats" }}
        action={
          chat?.isRunning && (
            <Button variant="outline" onClick={() => stop.mutate()}>
              Stop
            </Button>
          )
        }
      />
      <DataState isLoading={isLoading} error={error} onRetry={() => void refetch()}>
        <ol aria-label="Messages" className="space-y-6 pb-6">
          {messages.map((message, index) => (
            <Message key={index} message={message} />
          ))}
        </ol>
        {chat?.isRunning && (
          <p role="status" className="pb-6 text-sm text-muted-foreground">
            Claude is working…
          </p>
        )}
        {chat?.error && (
          <p role="alert" className="pb-6 text-sm text-destructive">
            {chat.error}
          </p>
        )}
        <div className="sticky bottom-0 border-t bg-background py-4">
          <Composer
            label="Message Claude"
            submitLabel="Send"
            isPending={send.isPending || chat?.isRunning === true}
            onSubmit={submit}
          />
        </div>
        <div ref={end} />
      </DataState>
    </>
  );
};
