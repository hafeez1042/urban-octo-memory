import { FormActions, FormField } from "@repo/ui/patterns/Form";
import { PageHeader } from "@repo/ui/patterns/PageHeader";
import { Input } from "@repo/ui/primitives/input";
import { Textarea } from "@repo/ui/primitives/textarea";
import type { FormEvent } from "react";
import { useNavigate } from "react-router";
import { useCreateTask } from "../api/mutations";
import { useSettings } from "../api/queries";
import { WorkItemPicker } from "../components/WorkItemPicker";

export const NewTaskPage = () => {
  const navigate = useNavigate();
  const createTask = useCreateTask();
  const { data: settings } = useSettings();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createTask.mutate(
      { title: String(form.get("title")), prompt: String(form.get("prompt")) },
      { onSuccess: () => void navigate("/tasks") },
    );
  };

  return (
    <>
      <PageHeader title="New task" back={{ to: "/tasks", label: "Tasks" }} />
      <div className="max-w-xl space-y-10">
        <form onSubmit={submit} className="space-y-6">
          <FormField label="Title">
            {(control) => <Input {...control} name="title" required maxLength={200} autoComplete="off" />}
          </FormField>
          <FormField label="What should be done?" optional>
            {(control) => <Textarea {...control} name="prompt" className="min-h-32" />}
          </FormField>
          <FormActions
            submitLabel="Start task"
            pendingLabel="Starting…"
            isPending={createTask.isPending}
            cancelTo="/tasks"
          />
        </form>
        {settings?.azure.hasToken && (
          <section>
            <h2 className="mb-3 text-sm font-medium">Open work items</h2>
            <WorkItemPicker />
          </section>
        )}
      </div>
    </>
  );
};
