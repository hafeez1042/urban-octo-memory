import { DataState } from "@ui/patterns/DataState";
import { PageHeader } from "@ui/patterns/PageHeader";
import { LoadMore } from "@ui/patterns/Pagination";
import { StatusBadge } from "@ui/patterns/StatusBadge";
import { Button } from "@ui/primitives/button";
import { Input } from "@ui/primitives/input";
import { useState } from "react";
import { Link } from "react-router";
import { useChats } from "../api/queries";
import { formatWhen } from "../lib/format";

const SEARCH_FROM = 10;
const ROWS = 20;

const NewChatButton = () => (
  <Button asChild>
    <Link to="/chats/new">New chat</Link>
  </Button>
);

export const ChatsPage = () => {
  const { data, isLoading, error, refetch } = useChats();
  const chats = data ?? [];
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(ROWS);
  const visible = chats.filter((chat) => chat.title.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <PageHeader title="Chats" action={chats.length > 0 && <NewChatButton />} />
      {chats.length >= SEARCH_FROM && (
        <Input
          type="search"
          aria-label="Search chats"
          placeholder="Search chats…"
          className="mb-4 sm:max-w-xs"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <DataState
        isLoading={isLoading}
        error={data ? null : error}
        onRetry={() => void refetch()}
        isEmpty={visible.length === 0}
        empty={search ? { title: "No matching chats" } : { title: "No chats yet", action: <NewChatButton /> }}
      >
        <ul className="divide-y rounded-lg border">
          {visible.slice(0, limit).map((chat) => (
            <li
              key={chat.id}
              className="relative flex items-center justify-between gap-4 px-4 py-3 text-sm hover:bg-muted/50"
            >
              <Link
                to={`/chats/${chat.id}`}
                className="min-w-0 truncate font-medium after:absolute after:inset-0"
              >
                {chat.title}
              </Link>
              {chat.isRunning ? (
                <StatusBadge tone="info">Answering</StatusBadge>
              ) : (
                <time dateTime={chat.updatedAt} className="shrink-0 text-muted-foreground tabular-nums">
                  {formatWhen(chat.updatedAt)}
                </time>
              )}
            </li>
          ))}
        </ul>
        <LoadMore
          hasMore={visible.length > limit}
          isPending={false}
          onLoadMore={() => setLimit(limit + ROWS)}
        />
      </DataState>
    </>
  );
};
