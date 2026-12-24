import { DataState } from "@repo/ui/patterns/DataState";
import { PageHeader } from "@repo/ui/patterns/PageHeader";
import { LoadMore } from "@repo/ui/patterns/Pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/primitives/table";
import { formatDateTime } from "@/lib/format";
import { useGetAuditLogs } from "@/queries/useGetAuditLogs";

/** `example_task.created` → `Example task created` */
const describeEvent = (event: string) => {
  const words = event.replaceAll(/[._]/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export const ActivityPage = () => {
  const { items, isLoading, error, retry, hasMore, isLoadingMore, loadMore } = useGetAuditLogs();
  return (
    <>
      <PageHeader title="Activity" />
      <DataState
        isLoading={isLoading}
        error={error}
        onRetry={retry}
        isEmpty={items.length === 0}
        empty={{ title: "No activity yet" }}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Event</TableHead>
              <TableHead>By</TableHead>
              <TableHead className="text-right">When</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="whitespace-normal">{describeEvent(entry.event)}</TableCell>
                <TableCell className="max-w-48 truncate">{entry.actor_name}</TableCell>
                <TableCell className="text-right whitespace-normal text-muted-foreground tabular-nums">
                  {formatDateTime(entry.created_at)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <LoadMore hasMore={hasMore} isPending={isLoadingMore} onLoadMore={loadMore} />
      </DataState>
    </>
  );
};
