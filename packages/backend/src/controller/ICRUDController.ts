import type { RequestHandler } from "express";

export interface ICRUDController {
  create: RequestHandler;
  getAll: RequestHandler;
  getById: RequestHandler<{ id: string }>;
  update: RequestHandler<{ id: string }>;
  delete: RequestHandler<{ id: string }>;
}
