import type { Page } from "@playwright/test";
import { makeId, mockCollection } from "./api";

export const makeTask = (id: number, change: object = {}) => ({
  id: makeId(id),
  title: `Task ${id}`,
  description: "",
  completed: false,
  created_at: "2026-01-05T09:00:00.000Z",
  updated_at: "2026-01-05T09:00:00.000Z",
  ...change,
});

export const mockTasks = (page: Page, initial = [makeTask(1)]) =>
  mockCollection(page, "/example-tasks", initial, makeTask);
