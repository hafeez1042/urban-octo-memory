import { z } from "zod";

export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 200;
const MAX_IN_VALUES = 200;
const MAX_TEXT = 200;

export const idParamSchema = z.object({ id: z.uuid() }).strict();

const valueSchema = z.union([z.string().max(500), z.number(), z.boolean()]);
const comparableSchema = z.union([z.string().max(100), z.number()]);
const textSchema = z.string().max(MAX_TEXT);

export const filterConditionsSchema = z
  .object({
    eq: valueSchema.nullable(),
    neq: valueSchema.nullable(),
    lt: comparableSchema,
    lte: comparableSchema,
    gt: comparableSchema,
    gte: comparableSchema,
    // Without null: SQL never finds it in a list, and `nin` with a null in it finds nothing at all.
    in: z.array(valueSchema).max(MAX_IN_VALUES),
    nin: z.array(valueSchema).max(MAX_IN_VALUES),
    contains: textSchema,
    startsWith: textSchema,
    endsWith: textSchema,
  })
  .partial()
  .strict();

export const queryParamsSchema = z
  .object({
    q: z.string().trim().max(MAX_TEXT).optional(),
    filter: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), filterConditionsSchema).optional(),
    orderBy: z
      .string()
      .regex(/^[a-z][a-z0-9_]*$/)
      .optional(),
    order: z.enum(["asc", "dsc"]).optional(),
    limit: z.number().int().positive().max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
    skip: z.number().int().nonnegative().optional(),
    cursor: z.string().min(1).max(500).optional(),
    expand: z.boolean().optional(),
    deleted: z.boolean().optional(),
    updatedSince: z.iso.datetime().optional(),
  })
  .strict();

export type IFilterConditions = z.infer<typeof filterConditionsSchema>;
export type IQueryStringParams = z.infer<typeof queryParamsSchema>;
