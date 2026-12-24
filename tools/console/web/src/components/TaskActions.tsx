import { ConfirmDialog } from "@repo/ui/patterns/ConfirmDialog";
import { RowMenu } from "@repo/ui/patterns/RowMenu";
import { Button } from "@repo/ui/primitives/button";
import { useState } from "react";
import { useNavigate } from "react-router";
import type { ITask } from "../../../shared/types.ts";
import { useDeleteTask, useOpenPullRequest, useStopTask } from "../api/mutations";

export const isActive = (task: ITask) => task.status === "running" || task.status === "queued";

export const StopTask = ({ task }: { task: ITask }) => {
  const stop = useStopTask(task.id);
  return (
    <Button variant="outline" disabled={stop.isPending} onClick={() => stop.mutate()}>
      Stop
    </Button>
  );
};

export const PullRequest = ({ task }: { task: ITask }) => {
  const open = useOpenPullRequest(task.id);
  if (task.pullRequestUrl) {
    return (
      <Button variant="outline" asChild>
        <a href={task.pullRequestUrl} target="_blank" rel="noreferrer">
          View pull request
        </a>
      </Button>
    );
  }
  return (
    <Button disabled={open.isPending} onClick={() => open.mutate()}>
      {open.isPending ? "Creating…" : "Create pull request"}
    </Button>
  );
};

export const TaskMenu = ({ task }: { task: ITask }) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteTask = useDeleteTask(task.id);
  const navigate = useNavigate();

  const confirm = () => {
    // Left first, or this page would try to load what is gone.
    void navigate("/tasks");
    deleteTask.mutate();
  };

  return (
    <>
      <RowMenu label={task.title} destructive={{ label: "Delete", onSelect: () => setIsDeleting(true) }} />
      <ConfirmDialog
        open={isDeleting}
        title={`Delete “${task.title}”?`}
        description={`Unfinished changes are lost. Finished work stays on ${task.branch}.`}
        confirmLabel="Delete"
        onConfirm={confirm}
        onClose={() => setIsDeleting(false)}
      />
    </>
  );
};
