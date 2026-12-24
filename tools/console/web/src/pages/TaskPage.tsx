import { ConfirmDialog } from "@repo/ui/patterns/ConfirmDialog";
import { DataState } from "@repo/ui/patterns/DataState";
import { PageHeader } from "@repo/ui/patterns/PageHeader";
import { StatusBadge } from "@repo/ui/patterns/StatusBadge";
import { Button } from "@repo/ui/primitives/button";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { ITask } from "../../../shared/types.ts";
import { useDeleteTask, useOpenPullRequest, useResumeTask, useStopTask } from "../api/mutations";
import { useSettings, useTask } from "../api/queries";
import { Composer } from "../components/Composer";
import { PipelineSteps } from "../components/PipelineSteps";
import { TaskLog } from "../components/TaskLog";
import { TASK_STATUS } from "../components/taskStatus";

const isActive = (task: ITask) => task.status === "running" || task.status === "queued";

/** The one next step for this task. */
const TaskAction = ({ task }: { task: ITask }) => {
  const stop = useStopTask(task.id);
  const openPullRequest = useOpenPullRequest(task.id);
  const { data: settings } = useSettings();

  if (isActive(task)) {
    return (
      <Button variant="outline" disabled={stop.isPending} onClick={() => stop.mutate()}>
        Stop
      </Button>
    );
  }
  if (task.pullRequestUrl) {
    return (
      <Button variant="outline" asChild>
        <a href={task.pullRequestUrl} target="_blank" rel="noreferrer">
          View pull request
        </a>
      </Button>
    );
  }
  if (task.status !== "done" || !settings?.azure.hasToken) return null;
  return (
    <Button disabled={openPullRequest.isPending} onClick={() => openPullRequest.mutate()}>
      {openPullRequest.isPending ? "Sending…" : "Create pull request"}
    </Button>
  );
};

const FollowUp = ({ task }: { task: ITask }) => {
  const resume = useResumeTask(task.id);
  const isDone = task.status === "done";
  return (
    <section className="space-y-3">
      {task.reason && (
        <p role="alert" className="max-h-60 overflow-y-auto rounded-lg border border-warning p-3 text-sm break-words whitespace-pre-wrap">
          {task.reason}
        </p>
      )}
      <Composer
        label={isDone ? "Ask for a change" : "Answer, or leave empty to try again"}
        submitLabel={isDone ? "Send" : "Continue"}
        allowEmpty={!isDone}
        isPending={resume.isPending}
        onSubmit={resume.mutateAsync}
      />
    </section>
  );
};

const DeleteTask = ({ task }: { task: ITask }) => {
  const [isOpen, setIsOpen] = useState(false);
  const deleteTask = useDeleteTask(task.id);
  const navigate = useNavigate();
  return (
    <>
      <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setIsOpen(true)}>
        Delete task
      </Button>
      <ConfirmDialog
        open={isOpen}
        title={`Delete “${task.title}”?`}
        description={`Its folder and any unfinished changes are removed. Finished work stays on ${task.branch}.`}
        confirmLabel="Delete task"
        onConfirm={() => deleteTask.mutate(undefined, { onSuccess: () => void navigate("/tasks") })}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
};

export const TaskPage = () => {
  const { id = "" } = useParams();
  const { data, isLoading, error, refetch } = useTask(id);
  const task = data?.task;

  return (
    <>
      <PageHeader
        title={task?.title ?? "Task"}
        back={{ to: "/tasks", label: "Tasks" }}
        action={task && <TaskAction task={task} />}
      />
      <DataState isLoading={isLoading} error={error} onRetry={() => void refetch()}>
        {task && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <PipelineSteps runs={task.runs} />
              <StatusBadge tone={TASK_STATUS[task.status].tone}>{TASK_STATUS[task.status].label}</StatusBadge>
            </div>
            {!isActive(task) && <FollowUp task={task} />}
            {data.log.length > 0 && <TaskLog log={data.log} />}
            <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-muted-foreground">
              <span className="min-w-0 break-all">{task.branch}</span>
              {task.runs.length > 0 && !isActive(task) && (
                <Link to={`/chats/${task.sessionId}`} className="hover:text-foreground">
                  Open chat
                </Link>
              )}
              {!isActive(task) && <DeleteTask task={task} />}
            </div>
          </div>
        )}
      </DataState>
    </>
  );
};
