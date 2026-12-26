import type { IQueryOptions } from "@repo/types/src/types";
import { useListQuery, useQuery } from "@/hooks/useQuery";
import { exampleTaskService } from "@/services/exampleTask.service";

export const useGetExampleTasks = (query: IQueryOptions) =>
  useListQuery({ key: ["example-tasks", "list", query], load: () => exampleTaskService.getPage(query) });

export const useGetExampleTask = (id: string | undefined) =>
  useQuery({
    key: ["example-tasks", "detail", id],
    load: () => exampleTaskService.getById(id ?? ""),
    enabled: id !== undefined,
  });
