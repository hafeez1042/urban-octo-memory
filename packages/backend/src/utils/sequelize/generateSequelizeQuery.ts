import { Op, type FindOptions, type WhereOptions } from "sequelize";
import type { IFilterConditions, IQueryOptions } from "@repo/types/lib/types";
import { ValidationError } from "../../errors/ValidationError";

const OPERATORS = {
  eq: Op.eq,
  neq: Op.ne,
  lt: Op.lt,
  lte: Op.lte,
  gt: Op.gt,
  gte: Op.gte,
  in: Op.in,
  nin: Op.notIn,
} as const;

const TEXT_PATTERNS = {
  contains: (value: string) => `%${value}%`,
  startsWith: (value: string) => `${value}%`,
  endsWith: (value: string) => `%${value}`,
} as const;

/** Makes `%` and `_` in user input literal. */
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

const toConditions = (conditions: IFilterConditions): WhereOptions[] => [
  ...Object.entries(OPERATORS)
    .filter(([key]) => conditions[key as keyof typeof OPERATORS] !== undefined)
    .map(([key, operator]) => ({ [operator]: conditions[key as keyof typeof OPERATORS] })),
  ...Object.entries(TEXT_PATTERNS)
    .filter(([key]) => conditions[key as keyof typeof TEXT_PATTERNS] !== undefined)
    .map(([key, pattern]) => ({
      [Op.iLike]: pattern(escapeLike(conditions[key as keyof typeof TEXT_PATTERNS] as string)),
    })),
];

export interface IQueryRules {
  /** The only columns a client may filter or sort by. */
  columns: ReadonlySet<string>;
  search?: (text: string) => WhereOptions;
  scope?: WhereOptions;
}

const assertColumn = (columns: ReadonlySet<string>, column: string, path: string) => {
  if (!columns.has(column)) throw new ValidationError({ [path]: ["Unknown field"] });
};

/** Clauses are ANDed as a list so no filter can overwrite the scope. */
export const buildWhere = (query: IQueryOptions, rules: IQueryRules): WhereOptions => {
  const clauses: WhereOptions[] = [];
  if (rules.scope) clauses.push(rules.scope);
  if (query.q && rules.search) clauses.push(rules.search(escapeLike(query.q)));
  if (query.updatedSince) clauses.push({ updated_at: { [Op.gte]: new Date(query.updatedSince) } });
  for (const [column, conditions] of Object.entries(query.filter ?? {})) {
    assertColumn(rules.columns, column, `query.filter.${column}`);
    for (const condition of toConditions(conditions)) clauses.push({ [column]: condition });
  }
  return { [Op.and]: clauses };
};

export const buildOrder = (query: IQueryOptions, rules: IQueryRules): FindOptions["order"] => {
  if (!query.orderBy) return [["created_at", "DESC"], ["id", "DESC"]];
  assertColumn(rules.columns, query.orderBy, "query.orderBy");
  return [[query.orderBy, query.order === "dsc" ? "DESC" : "ASC"], ["id", "ASC"]];
};
