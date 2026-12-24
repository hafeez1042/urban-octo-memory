import { useNavigate } from "react-router";
import type { IExampleTask } from "@repo/types/src/schema/exampleTask";
import type { ISerialized } from "@repo/types/src/types.sql";
import { RowMenu } from "@repo/ui/patterns/RowMenu";
import { StatusBadge } from "@repo/ui/patterns/StatusBadge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/primitives/table";
import { formatDateTime } from "@/lib/format";
import { useUpdateExampleTask } from "@/mutations/useExampleTaskMutations";

type ITask = ISerialized<IExampleTask>;

export interface IExampleTaskTableProps {
  items: ITask[];
  canWrite: boolean;
  onDelete: (task: ITask) => void;
}

export const ExampleTaskTable = ({ items, canWrite, onDelete }: IExampleTaskTableProps) => {
  const navigate = useNavigate();
  const updateTask = useUpdateExampleTask();
  const actionsFor = ({ id, completed }: ITask) => [
    { label: "Edit", onSelect: () => void navigate(`/example-tasks/${id}/edit`) },
    {
      label: completed ? "Reopen" : "Mark as done",
      onSelect: () => updateTask.save({ id, completed: !completed }),
    },
  ];

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Title</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right max-sm:hidden">Updated</TableHead>
          {canWrite && (
            <TableHead className="w-12">
              <span className="sr-only">Actions</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((task) => (
          <TableRow key={task.id}>
            <TableCell className="max-w-64 truncate font-medium" title={task.title}>
              {task.title}
            </TableCell>
            <TableCell>
              <StatusBadge tone={task.completed ? "success" : "neutral"}>
                {task.completed ? "Done" : "Open"}
              </StatusBadge>
            </TableCell>
            <TableCell className="text-right text-muted-foreground tabular-nums max-sm:hidden">
              {formatDateTime(task.updated_at)}
            </TableCell>
            {canWrite && (
              <TableCell>
                <RowMenu
                  label={task.title}
                  actions={actionsFor(task)}
                  destructive={{ label: "Delete", onSelect: () => onDelete(task) }}
                />
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
