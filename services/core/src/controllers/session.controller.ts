import type { RequestHandler } from "express";
import { requestContext } from "@repo/backend/lib/context/requestContext";
import { BaseController } from "@repo/backend/lib/controller/BaseController";
import type { IUser } from "@repo/types/lib/schema/user";
import { userService } from "../services/user.service";

export class SessionController extends BaseController<IUser> {
  constructor() {
    super(userService);
  }

  /** The signed-in user and their permissions; the web app shows or hides actions from this. */
  me: RequestHandler = (_req, res) => this.v1Response(res, requestContext.actor());
}

export const sessionController = new SessionController();
