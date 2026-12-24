import { DataState } from "@repo/ui/patterns/DataState";
import { Button } from "@repo/ui/primitives/button";
import { useNavigate } from "react-router";
import { useImportWorkItem } from "../api/mutations";
import { useWorkItems } from "../api/queries";

/** Open Azure DevOps work items; starting one creates a task from it. */
export const WorkItemPicker = () => {
  const { data, isLoading, error, refetch } = useWorkItems();
  const importItem = useImportWorkItem();
  const navigate = useNavigate();

  const start = (id: number) =>
    importItem.mutate(id, { onSuccess: () => void navigate("/tasks") });

  return (
    <DataState
      isLoading={isLoading}
      error={data ? null : error}
      onRetry={() => void refetch()}
      isEmpty={data?.length === 0}
      empty={{ title: "No open work items" }}
    >
      <ul className="divide-y rounded-lg border">
        {data?.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
            <div className="min-w-0">
              <p className="truncate font-medium">{item.title}</p>
              <p className="text-muted-foreground">
                {item.type} {item.id} · {item.state}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              aria-label={`Start ${item.title}`}
              disabled={importItem.isPending}
              onClick={() => start(item.id)}
            >
              Start
            </Button>
          </li>
        ))}
      </ul>
    </DataState>
  );
};
