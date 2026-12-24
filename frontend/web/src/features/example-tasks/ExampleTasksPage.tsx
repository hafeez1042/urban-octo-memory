import { useState } from "react";
import { Link } from "react-router";
import type { IExampleTask } from "@repo/types/src/schema/exampleTask";
import { PermissionEnum } from "@repo/types/src/schema/user";
import type { ISerialized } from "@repo/types/src/types.sql";
import { ConfirmDialog } from "@repo/ui/patterns/ConfirmDialog";
import { DataState } from "@repo/ui/patterns/DataState";
import { PageHeader } from "@repo/ui/patterns/PageHeader";
import { Pager } from "@repo/ui/patterns/Pagination";
import { Button } from "@repo/ui/primitives/button";
import { Input } from "@repo/ui/primitives/input";
import { useClampedPage, useListParams } from "@/hooks/useListParams";
import { useOrigin } from "@/hooks/useOrigin";
import { useDeleteExampleTask } from "@/mutations/useExampleTaskMutations";
import { useAuth } from "@/providers/AuthProvider";
import { useGetExampleTasks } from "@/queries/useGetExampleTasks";
import { ExampleTaskTable } from "./components/ExampleTaskTable";

const PAGE_SIZE = 20;

const NewTaskButton = () => (
  <Button asChild>
    <Link to="/example-tasks/new" state={useOrigin()}>
      New task
    </Link>
  </Button>
);

interface IDeleteTaskDialogProps {
  task: ISerialized<IExampleTask>;
  onClose: () => void;
}

const DeleteTaskDialog = ({ task, onClose }: IDeleteTaskDialogProps) => {
  const deleteTask = useDeleteExampleTask();
  return (
    <ConfirmDialog
      open
      title={`Delete “${task.title}”?`}
      description="It will be removed from your list."
      confirmLabel="Delete task"
      pendingLabel="Deleting…"
      isPending={deleteTask.isPending}
      onConfirm={() => deleteTask.save(task.id, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
};

const FILTERED_EMPTY = { title: "No matching tasks", description: "Try a different search." };

export const ExampleTasksPage = () => {
  const canWrite = useAuth().can(PermissionEnum.EXAMPLE_TASK_WRITE);
  const { search, text, setText, page, setPage } = useListParams();
  const { data, isLoading, error, retry } = useGetExampleTasks({
    q: search || undefined,
    limit: PAGE_SIZE,
    skip: (page - 1) * PAGE_SIZE,
  });
  const [deleting, setDeleting] = useState<ISerialized<IExampleTask>>();

  useClampedPage({ page, setPage, pageSize: PAGE_SIZE, total: data?.meta.total });

  const items = data?.items ?? [];
  const isFiltered = search !== "" || page > 1;
  const isFirstUse = data?.meta.total === 0 && !isFiltered;

  return (
    <>
      <PageHeader title="Tasks" action={canWrite && !isFirstUse && <NewTaskButton />} />
      {!isFirstUse && (
        <Input
          type="search"
          aria-label="Search tasks"
          placeholder="Search tasks…"
          className="mb-4 max-w-xs"
          maxLength={200}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      )}
      <DataState
        isLoading={isLoading}
        error={error}
        onRetry={retry}
        isEmpty={items.length === 0}
        empty={isFiltered ? FILTERED_EMPTY : { title: "No tasks yet", action: canWrite && <NewTaskButton /> }}
      >
        <ExampleTaskTable items={items} canWrite={canWrite} onDelete={setDeleting} />
        <Pager page={page} pageSize={PAGE_SIZE} total={data?.meta.total} onPageChange={setPage} />
      </DataState>
      {deleting && <DeleteTaskDialog task={deleting} onClose={() => setDeleting(undefined)} />}
    </>
  );
};
