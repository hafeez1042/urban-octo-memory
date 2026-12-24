import type { Request, RequestHandler } from "express";
import type { ZodType } from "zod";
import { ValidationError } from "../errors/ValidationError";

export type IValidationSchemas = Partial<Record<"body" | "query" | "params", ZodType>>;

/** Express 5 exposes `req.query` as a getter, so a plain assignment is silently lost. */
export const replaceQuery = (req: Request, value: unknown): void => {
  Object.defineProperty(req, "query", { value, writable: true, enumerable: true, configurable: true });
};

/** Validates every given source and reports all failures together. */
export const validate = (schemas: IValidationSchemas): RequestHandler => (req, _res, next) => {
  const failures: Record<string, string[]> = {};

  for (const source of ["params", "query", "body"] as const) {
    const schema = schemas[source];
    if (!schema) continue;
    const result = schema.safeParse(req[source]);
    if (result.success) {
      if (source === "query") replaceQuery(req, result.data);
      else req[source] = result.data;
      continue;
    }
    for (const issue of result.error.issues) {
      const fields = issue.code === "unrecognized_keys" ? issue.keys : [issue.path.join(".") || "(root)"];
      for (const field of fields) (failures[field] ??= []).push(issue.message);
    }
  }

  if (Object.keys(failures).length > 0) throw new ValidationError(failures);
  next();
};
