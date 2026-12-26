import { Op, type WhereOptions } from "sequelize";
import { requestContext } from "@repo/backend/lib/context/requestContext";
import { BaseRepository } from "@repo/backend/lib/repositories/BaseRepository.sequelize";
import type { IExampleTask } from "@repo/types/lib/schema/exampleTask";
import { PermissionEnum } from "@repo/types/lib/schema/user";
import { ExampleTask } from "../models/exampleTask.model";

export class ExampleTaskRepository extends BaseRepository<IExampleTask> {
  constructor() {
    super(ExampleTask);
  }

  protected getSearchQuery(text: string): WhereOptions {
    return { title: { [Op.iLike]: `%${text}%` } };
  }

  protected getScope(): WhereOptions | undefined {
    if (requestContext.can(PermissionEnum.EXAMPLE_TASK_ALL)) return undefined;
    return { created_by: requestContext.actorId() };
  }
}

export const exampleTaskRepository = new ExampleTaskRepository();
