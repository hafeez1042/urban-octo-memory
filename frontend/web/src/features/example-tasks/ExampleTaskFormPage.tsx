import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router";
import { updateExampleTaskSchema } from "@repo/types/src/contracts/exampleTask";
import { DataState } from "@repo/ui/patterns/DataState";
import { FormActions, FormField } from "@repo/ui/patterns/Form";
import { PageHeader } from "@repo/ui/patterns/PageHeader";
import { Input } from "@repo/ui/primitives/input";
import { Textarea } from "@repo/ui/primitives/textarea";
import { applyFieldErrors } from "@/lib/applyFieldErrors";
import { useCreateExampleTask, useUpdateExampleTask } from "@/mutations/useExampleTaskMutations";
import { useGetExampleTask } from "@/queries/useGetExampleTasks";

const LIST_PATH = "/example-tasks";
const formSchema = updateExampleTaskSchema.pick({ title: true, description: true }).required();

interface ITaskValues {
  title: string;
  description: string;
}

const ExampleTaskForm = ({ id, values }: { id?: string; values: ITaskValues }) => {
  const navigate = useNavigate();
  const createTask = useCreateExampleTask();
  const updateTask = useUpdateExampleTask();
  const form = useForm<ITaskValues>({ resolver: zodResolver(formSchema), defaultValues: values });
  const { errors } = form.formState;

  const submit = form.handleSubmit((input) => {
    const outcome = {
      onSuccess: () => void navigate(LIST_PATH),
      onError: (error: Error) => applyFieldErrors(error, form.setError),
    };
    if (id) updateTask.save({ id, ...input }, outcome);
    else createTask.save({ ...input, completed: false }, outcome);
  });

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="max-w-xl space-y-6">
      <FormField label="Title" error={errors.title?.message}>
        {(control) => <Input {...control} {...form.register("title")} autoComplete="off" />}
      </FormField>
      <FormField label="Description" optional error={errors.description?.message}>
        {(control) => <Textarea {...control} {...form.register("description")} rows={5} />}
      </FormField>
      <FormActions
        submitLabel={id ? "Save changes" : "Create task"}
        pendingLabel={id ? "Saving…" : "Creating…"}
        isPending={createTask.isPending || updateTask.isPending}
        cancelTo={LIST_PATH}
      />
    </form>
  );
};

export const ExampleTaskFormPage = () => {
  const { id } = useParams();
  const { data: task, isLoading, error, retry } = useGetExampleTask(id);
  return (
    <>
      <PageHeader title={id ? "Edit task" : "New task"} back={{ to: LIST_PATH, label: "Tasks" }} />
      <DataState isLoading={isLoading} error={error} onRetry={retry}>
        <ExampleTaskForm
          key={id}
          id={id}
          values={{ title: task?.title ?? "", description: task?.description ?? "" }}
        />
      </DataState>
    </>
  );
};
