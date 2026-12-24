import type { Page } from "@playwright/test";
import type { IExampleTask } from "@repo/types/lib/schema/exampleTask";
import type { ISerialized } from "@repo/types/lib/types.sql";
import { makeId, mockCollection, STAMPS } from "./api";

export const makeExampleTask = (
  id: number,
  change: Partial<ISerialized<IExampleTask>> = {},
): ISerialized<IExampleTask> => ({
  id: makeId(id),
  title: `Task ${id}`,
  description: "",
  completed: false,
  ...STAMPS,
  ...change,
});

export const mockExampleTasks = (page: Page, initial = [makeExampleTask(1)]) =>
  mockCollection(page, "/example-tasks", initial, makeExampleTask);
