import { DataState } from "@repo/ui/patterns/DataState";
import { PageHeader } from "@repo/ui/patterns/PageHeader";
import { StatusBadge } from "@repo/ui/patterns/StatusBadge";
import { Button } from "@repo/ui/primitives/button";
import { Link } from "react-router";
import type { ITask, ITaskStatus } from "../../../shared/types.ts";
import { useTasks } from "../api/queries";
import { BuildPlan } from "../components/BuildPlan";
import { PipelineSteps } from "../components/PipelineSteps";
import { TASK_STATUS } from "../components/taskStatus";

const ORDER = Object.keys(TASK_STATUS) as ITaskStatus[];

const NewTaskButton = () => (
  <Button asChild>
    <Link to="/tasks/new">New task</Link>
  </Button>
);

const TaskRow = ({ task }: { task: ITask }) => {
  const { label, tone } = TASK_STATUS[task.status];
  return (
    <li className="relative space-y-2 p-4 hover:bg-muted/50">
      <div className="flex items-center justify-between gap-4">
        <Link to={`/tasks/${task.id}`} className="min-w-0 truncate font-medium after:absolute after:inset-0">
          {task.title}
        </Link>
        <StatusBadge tone={tone}>{label}</StatusBadge>
      </div>
      <PipelineSteps runs={task.runs} />
      {task.reason && <p className="line-clamp-2 text-sm text-muted-foreground">{task.reason}</p>}
    </li>
  );
};

export const TasksPage = () => {
  const { data, isLoading, error, refetch } = useTasks();
  const tasks = (data?.tasks ?? []).toSorted((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));

  return (
    <>
      <PageHeader title="Tasks" action={tasks.length > 0 && <NewTaskButton />} />
      <DataState
        isLoading={isLoading}
        error={error}
        onRetry={() => void refetch()}
        isEmpty={tasks.length === 0}
        empty={{ title: "No tasks yet", action: <NewTaskButton /> }}
      >
        <ul className="divide-y rounded-lg border">
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </ul>
      </DataState>
      {data?.plan && <BuildPlan plan={data.plan} />}
    </>
  );
};
