import { ConfirmDialog } from "@ui/patterns/ConfirmDialog";
import { RowMenu } from "@ui/patterns/RowMenu";
import { Button } from "@ui/primitives/button";
import { useState } from "react";
import { useNavigate } from "react-router";
import type { ITask } from "../../../shared/types.ts";
import { useDeleteTask, useSendPullRequest, useStopTask } from "../api/mutations";

export const isActive = (task: ITask) => task.status === "running" || task.status === "queued";

export const StopTask = ({ task }: { task: ITask }) => {
  const stop = useStopTask(task.id);
  return (
    <Button variant="outline" disabled={stop.isPending} onClick={() => stop.mutate()}>
      Stop
    </Button>
  );
};

export const isSent = (task: ITask) => task.pullRequestUrl !== undefined && !task.hasUnsentWork;

export const PullRequest = ({ task }: { task: ITask }) => {
  const send = useSendPullRequest(task.id);
  if (isSent(task)) {
    return (
      <Button variant="outline" asChild>
        <a href={task.pullRequestUrl} target="_blank" rel="noreferrer">
          View pull request
        </a>
      </Button>
    );
  }
  const label = task.pullRequestUrl ? "Update pull request" : "Create pull request";
  return (
    <Button disabled={send.isPending} onClick={() => send.mutate()}>
      {send.isPending ? "Sending…" : label}
    </Button>
  );
};

export const TaskMenu = ({ task }: { task: ITask }) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteTask = useDeleteTask(task.id);
  const navigate = useNavigate();
  /** In place of this page, so Back does not lead to a task that is gone. */
  const leave = () => void navigate("/tasks", { replace: true });

  return (
    <>
      <RowMenu label={task.title} destructive={{ label: "Delete", onSelect: () => setIsDeleting(true) }} />
      <ConfirmDialog
        open={isDeleting}
        title={`Delete “${task.title}”?`}
        description={`Unfinished changes are lost. Finished work stays on ${task.branch}.`}
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        isPending={deleteTask.isPending}
        onConfirm={() => deleteTask.mutate(undefined, { onSuccess: leave })}
        onClose={() => setIsDeleting(false)}
      />
    </>
  );
};
