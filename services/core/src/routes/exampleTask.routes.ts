import { Router } from "express";
import { authorizationMiddleware } from "@repo/backend/lib/middleware/authorization.middleware";
import { parseQueryMiddleware } from "@repo/backend/lib/middleware/parseQuery.middleware";
import { validate } from "@repo/backend/lib/middleware/validate.middleware";
import { idParamSchema } from "@repo/types/lib/contracts/common";
import { createExampleTaskSchema, updateExampleTaskSchema } from "@repo/types/lib/contracts/exampleTask";
import { PermissionEnum } from "@repo/types/lib/schema/user";
import { exampleTaskController } from "../controllers/exampleTask.controller";

const canRead = authorizationMiddleware([PermissionEnum.EXAMPLE_TASK_READ]);
const canWrite = authorizationMiddleware([PermissionEnum.EXAMPLE_TASK_WRITE]);
const withId = validate({ params: idParamSchema });

export const exampleTaskRoutes: Router = Router();

exampleTaskRoutes.get("/", canRead, parseQueryMiddleware, exampleTaskController.getAll);
exampleTaskRoutes.get("/:id", canRead, withId, exampleTaskController.getById);
exampleTaskRoutes.post(
  "/",
  canWrite,
  validate({ body: createExampleTaskSchema }),
  exampleTaskController.create,
);
exampleTaskRoutes.patch(
  "/:id",
  canWrite,
  validate({ params: idParamSchema, body: updateExampleTaskSchema }),
  exampleTaskController.update,
);
exampleTaskRoutes.delete("/:id", canWrite, withId, exampleTaskController.delete);
