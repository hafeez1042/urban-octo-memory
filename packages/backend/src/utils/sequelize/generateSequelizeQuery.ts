import { Op, type FindOptions, type WhereOptions } from "sequelize";
import { z, type ZodType } from "zod";
import type { IFilterConditions, IQueryOptions } from "@repo/types/lib/types";
import { ValidationError } from "../../errors/ValidationError";

const OPERATORS: Record<string, symbol> = {
  eq: Op.eq,
  neq: Op.ne,
  lt: Op.lt,
  lte: Op.lte,
  gt: Op.gt,
  gte: Op.gte,
  in: Op.in,
  nin: Op.notIn,
};

const TEXT_PATTERNS: Record<string, (value: string) => string> = {
  contains: (value) => `%${value}%`,
  startsWith: (value) => `${value}%`,
  endsWith: (value) => `%${value}`,
};
const TEXT_TYPES = new Set(["STRING", "TEXT", "CHAR", "CITEXT"]);

/** Also as text: JavaScript numbers are not exact enough for every amount and every big id. */
const exactNumber = z.union([z.number(), z.string().regex(/^-?\d{1,30}(\.\d{1,30})?$/)]);

/** What a column can be compared with, by Sequelize type. Columns of other types cannot be filtered. */
const COMPARABLE: Record<string, ZodType> = {
  UUID: z.uuid(),
  STRING: z.string(),
  TEXT: z.string(),
  CHAR: z.string(),
  CITEXT: z.string(),
  ENUM: z.string(),
  BOOLEAN: z.boolean(),
  DATE: z.iso.datetime({ offset: true }),
  DATEONLY: z.iso.date(),
  SMALLINT: z.number(),
  INTEGER: z.number(),
  BIGINT: exactNumber,
  DECIMAL: exactNumber,
  REAL: z.number(),
  FLOAT: z.number(),
  "DOUBLE PRECISION": z.number(),
};

/** Makes `%` and `_` in user input literal. */
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

export interface IQueryRules {
  /** The only columns a client may filter or sort by, with their Sequelize type. */
  columns: ReadonlyMap<string, string>;
  search?: (text: string) => WhereOptions;
  scope?: WhereOptions;
}

const refuse = (path: string, message: string) => new ValidationError({ [path]: [message] });

const typeOf = (columns: IQueryRules["columns"], column: string, path: string) => {
  const type = columns.get(column);
  if (!type) throw refuse(path, "Unknown field");
  return type;
};

/** Checked here, because Postgres answers a wrong type with an error that looks like our own mistake. */
const fits = (type: string, operator: string, value: unknown) => {
  if (operator in TEXT_PATTERNS) return TEXT_TYPES.has(type);
  if (value === null) return type in COMPARABLE;
  return [value].flat().every((item) => COMPARABLE[type]?.safeParse(item).success);
};

const toConditions = (column: string, type: string, conditions: IFilterConditions): WhereOptions[] =>
  Object.entries(conditions)
    .filter(([, value]) => value !== undefined)
    .map(([operator, value]) => {
      if (!fits(type, operator, value)) {
        throw refuse(`query.filter.${column}.${operator}`, "Does not fit this field");
      }
      const toPattern = TEXT_PATTERNS[operator];
      return toPattern
        ? { [column]: { [Op.iLike]: toPattern(escapeLike(String(value))) } }
        : { [column]: { [OPERATORS[operator] as symbol]: value } };
    });

/** Clauses are ANDed as a list so no filter can overwrite the scope. */
export const buildWhere = (query: IQueryOptions, rules: IQueryRules): WhereOptions => {
  const clauses: WhereOptions[] = [];
  if (rules.scope) clauses.push(rules.scope);
  if (query.q && rules.search) clauses.push(rules.search(escapeLike(query.q)));
  if (query.updatedSince) {
    typeOf(rules.columns, "updated_at", "query.updatedSince");
    clauses.push({ updated_at: { [Op.gte]: new Date(query.updatedSince) } });
  }
  for (const [column, conditions] of Object.entries(query.filter ?? {})) {
    const type = typeOf(rules.columns, column, `query.filter.${column}`);
    clauses.push(...toConditions(column, type, conditions));
  }
  return { [Op.and]: clauses };
};

export const buildOrder = (query: IQueryOptions, rules: IQueryRules): FindOptions["order"] => {
  if (!query.orderBy) {
    const direction = query.order === "asc" ? "ASC" : "DESC";
    return [
      ["created_at", direction],
      ["id", direction],
    ];
  }
  typeOf(rules.columns, query.orderBy, "query.orderBy");
  return [
    [query.orderBy, query.order === "dsc" ? "DESC" : "ASC"],
    ["id", "ASC"],
  ];
};
