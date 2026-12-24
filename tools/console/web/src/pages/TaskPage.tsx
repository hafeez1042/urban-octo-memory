import { DataState } from "@repo/ui/patterns/DataState";
import { PageHeader } from "@repo/ui/patterns/PageHeader";
import { StatusBadge } from "@repo/ui/patterns/StatusBadge";
import { useParams } from "react-router";
import type { ILogEntry, ITask } from "../../../shared/types.ts";
import { useSettings, useTask } from "../api/queries";
import { FollowUp } from "../components/FollowUp";
import { RunList } from "../components/RunList";
import { isActive, PullRequest, StopTask, TaskMenu } from "../components/TaskActions";
import { TASK_STATUS, waitingFor } from "../lib/taskGroups";

const useCanOpenPullRequest = (task?: ITask) => {
  const { data: settings } = useSettings();
  return task?.status === "done" && (settings?.azure.hasToken === true || task.pullRequestUrl !== undefined);
};

interface IDetailsProps {
  task: ITask;
  log: ILogEntry[];
  hasPrimaryAction: boolean;
}

const Details = ({ task, log, hasPrimaryAction }: IDetailsProps) => {
  const { label, tone } = TASK_STATUS[task.status];
  return (
    <div className="space-y-6">
      <div className="-mt-3 flex min-h-8 items-center gap-4 text-sm">
        <StatusBadge tone={tone}>{task.status === "queued" ? waitingFor(task) : label}</StatusBadge>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">{task.branch}</span>
        {!isActive(task) && <TaskMenu task={task} />}
      </div>
      {!isActive(task) && <FollowUp task={task} isSecondary={hasPrimaryAction} />}
      {task.runs.length > 0 ? (
        <RunList task={task} log={log} />
      ) : (
        <p className="text-sm break-words whitespace-pre-wrap">{task.prompt}</p>
      )}
    </div>
  );
};

export const TaskPage = () => {
  const { id = "" } = useParams();
  const { data, isLoading, error, refetch } = useTask(id);
  const task = data?.task;
  const canOpenPullRequest = useCanOpenPullRequest(task);

  return (
    <>
      <PageHeader
        title={task?.title ?? "Task"}
        back={{ to: "/tasks", label: "Tasks" }}
        action={
          (task && isActive(task) && <StopTask task={task} />) ||
          (task && canOpenPullRequest && <PullRequest task={task} />)
        }
      />
      <DataState isLoading={isLoading} error={data ? null : error} onRetry={() => void refetch()}>
        {data && (
          <Details
            task={data.task}
            log={data.log}
            hasPrimaryAction={canOpenPullRequest && !data.task.pullRequestUrl}
          />
        )}
      </DataState>
    </>
  );
};
