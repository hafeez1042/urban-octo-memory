import type { ICreateExampleTask, IUpdateExampleTask } from "@repo/types/src/contracts/exampleTask";
import type { IExampleTask } from "@repo/types/src/schema/exampleTask";
import { AbstractService } from "@/lib/AbstractService";

export class ExampleTaskService extends AbstractService<
  IExampleTask,
  ICreateExampleTask,
  IUpdateExampleTask
> {
  constructor() {
    super("/example-tasks");
  }
}

export const exampleTaskService = new ExampleTaskService();
