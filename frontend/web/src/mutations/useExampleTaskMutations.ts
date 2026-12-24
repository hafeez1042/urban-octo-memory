import type { ICreateExampleTask, IUpdateExampleTask } from "@repo/types/src/contracts/exampleTask";
import { useMutation } from "@/hooks/useMutation";
import { exampleTaskService } from "@/services/exampleTask.service";

const resource = "example-tasks";

export const useCreateExampleTask = () =>
  useMutation({
    resource,
    save: (body: ICreateExampleTask) => exampleTaskService.create(body),
    successMessage: "Task created",
  });

export const useUpdateExampleTask = () =>
  useMutation({
    resource,
    save: ({ id, ...body }: IUpdateExampleTask & { id: string }) => exampleTaskService.update(id, body),
    successMessage: "Task updated",
  });

export const useDeleteExampleTask = () =>
  useMutation({ resource, save: exampleTaskService.delete, successMessage: "Task deleted" });
