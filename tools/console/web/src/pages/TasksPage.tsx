import { DataState } from "@repo/ui/patterns/DataState";
import { PageHeader } from "@repo/ui/patterns/PageHeader";
import { Button } from "@repo/ui/primitives/button";
import { Link } from "react-router";
import { useTasks } from "../api/queries";
import { BuildPlan } from "../components/BuildPlan";
import { TaskGroup } from "../components/TaskGroup";
import { groupTasks } from "../lib/taskGroups";

const NewTaskButton = () => (
  <Button asChild>
    <Link to="/tasks/new">New task</Link>
  </Button>
);

export const TasksPage = () => {
  const { data, isLoading, error, refetch } = useTasks();
  const tasks = data?.tasks ?? [];
  const isEmpty = tasks.length === 0 && !data?.plan;

  return (
    <>
      <PageHeader title="Tasks" action={!isEmpty && <NewTaskButton />} />
      <DataState
        isLoading={isLoading}
        error={data ? null : error}
        onRetry={() => void refetch()}
        isEmpty={isEmpty}
        empty={{ title: "No tasks yet", action: <NewTaskButton /> }}
      >
        <div className="space-y-8">
          {groupTasks(tasks).map((group) => (
            <TaskGroup key={group.label} {...group} />
          ))}
          {data?.plan && <BuildPlan plan={data.plan} />}
        </div>
      </DataState>
    </>
  );
};
