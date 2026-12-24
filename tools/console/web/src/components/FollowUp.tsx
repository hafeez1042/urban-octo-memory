import type { ITask } from "../../../shared/types.ts";
import { useResumeTask } from "../api/mutations";
import { Composer } from "./Composer";

const wordsFor = ({ status, blocker, runs }: ITask) => {
  if (status === "done") return { label: "Ask for a change", submitLabel: "Send" };
  if (blocker?.isQuestion) return { label: "Your answer", submitLabel: "Send answer" };
  const isInterrupted = status === "stopped" || runs.at(-1)?.status === "stopped";
  return {
    label: "Add a note (optional)",
    submitLabel: isInterrupted ? "Continue" : "Try again",
    isOptional: true,
  };
};

export interface IFollowUpProps {
  task: ITask;
  /** The header already has the primary button. */
  isSecondary: boolean;
}

/** What a task that is not running needs from the person, and the place to say it. */
export const FollowUp = ({ task, isSecondary }: IFollowUpProps) => {
  const resume = useResumeTask(task.id);
  return (
    <section className="space-y-3">
      {task.blocker && (
        <p
          role="alert"
          className="rounded-lg border border-warning p-3 text-sm break-words whitespace-pre-wrap"
        >
          {task.blocker.message}
        </p>
      )}
      <Composer
        {...wordsFor(task)}
        isPending={resume.isPending}
        isSecondary={isSecondary}
        onSubmit={resume.mutateAsync}
      />
    </section>
  );
};
