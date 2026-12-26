import { BaseServices } from "@repo/backend/lib/services/BaseServices";
import type { IExampleTask } from "@repo/types/lib/schema/exampleTask";
import { exampleTaskRepository } from "../repositories/exampleTask.repository";

export class ExampleTaskService extends BaseServices<IExampleTask> {
  constructor() {
    super(exampleTaskRepository, { eventPrefix: "example_task" });
  }
}

export const exampleTaskService = new ExampleTaskService();
