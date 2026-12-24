import type { RequestHandler } from "express";
import { queryParamsSchema } from "@repo/types/lib/contracts/common";
import { BadRequestError } from "../errors/BadRequestError";
import { ValidationError } from "../errors/ValidationError";
import { replaceQuery } from "./validate.middleware";

const parseJson = (raw: unknown): unknown => {
  if (raw === undefined) return {};
  if (typeof raw !== "string") throw new BadRequestError("`query` must be a JSON string");
  try {
    return JSON.parse(raw);
  } catch {
    throw new BadRequestError("`query` is not valid JSON");
  }
};

/** Turns `?query={json}` into a validated `req.query.query`, always with a page limit. */
export const parseQueryMiddleware: RequestHandler = (req, _res, next) => {
  const result = queryParamsSchema.safeParse(parseJson(req.query.query));
  if (!result.success) {
    const failures: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      (failures[["query", ...issue.path].join(".")] ??= []).push(issue.message);
    }
    throw new ValidationError(failures);
  }
  replaceQuery(req, { ...req.query, query: result.data });
  next();
};
