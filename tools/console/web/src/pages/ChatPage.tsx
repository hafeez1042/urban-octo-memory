import { DataState } from "@ui/patterns/DataState";
import { PageHeader } from "@ui/patterns/PageHeader";
import { Button } from "@ui/primitives/button";
import { useState } from "react";
import { useParams } from "react-router";
import { useSendMessage, useStopChat } from "../api/mutations";
import { useChat } from "../api/queries";
import { Composer } from "../components/Composer";
import { Conversation } from "../components/Conversation";

const StopButton = ({ id }: { id: string }) => {
  const stop = useStopChat(id);
  return (
    <Button variant="outline" disabled={stop.isPending} onClick={() => stop.mutate()}>
      Stop
    </Button>
  );
};

export const ChatPage = () => {
  const { id: opened } = useParams();
  /** A new chat gets its id with the first message. */
  const [started, setStarted] = useState<string>();
  const id = opened ?? started;
  const { data: chat, isLoading, error, refetch } = useChat(id);
  const send = useSendMessage(id);

  const submit = async (text: string) => {
    const { id: sentTo } = await send.mutateAsync(text);
    if (id) return;
    setStarted(sentTo);
    // Past the router, which would open the page afresh, without what is being typed by now.
    window.history.replaceState(window.history.state, "", `/chats/${sentTo}`);
  };

  return (
    // As high as the header leaves, so that the input is at the bottom even when little was said.
    <div className="flex min-h-[calc(100dvh-7.5625rem)] flex-col max-sm:min-h-[calc(100dvh-9.5625rem)]">
      <PageHeader
        title={chat?.title ?? "New chat"}
        back={{ to: "/chats", label: "Chats" }}
        action={chat?.isRunning && <StopButton id={chat.id} />}
      />
      <DataState isLoading={isLoading} error={chat ? null : error} onRetry={() => void refetch()}>
        {chat && <Conversation chat={chat} />}
      </DataState>
      {(chat || !error) && (
        <div className="sticky bottom-0 mt-auto bg-background pt-2 pb-6">
          <Composer
            label="Message Claude"
            submitLabel="Send"
            isPending={send.isPending || isLoading || chat?.isRunning === true}
            startsFocused
            onSubmit={submit}
          />
        </div>
      )}
    </div>
  );
};
