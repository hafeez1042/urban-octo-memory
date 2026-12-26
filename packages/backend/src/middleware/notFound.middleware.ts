import type { RequestHandler } from "express";
import { NotFoundError } from "../errors/NotFoundError";

export const notFoundMiddleware: RequestHandler = () => {
  throw new NotFoundError();
};
