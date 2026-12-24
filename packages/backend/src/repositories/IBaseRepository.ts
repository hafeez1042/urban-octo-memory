import type { IQueryOptions, IQueryStringParams } from "@repo/types/lib/types";
import type { IPage } from "../services/IBaseServices";

export interface IUpdateResult<T> {
  item: T;
  /** Fields that really got another value. Empty: nothing was written. */
  changed: string[];
}

export interface IBaseRepository<T> {
  getPage(query: IQueryStringParams): Promise<IPage<T>>;
  getAll(query: IQueryOptions): Promise<T[]>;
  count(query: IQueryOptions): Promise<number>;
  getById(id: string): Promise<T | null>;
  findOne(query: IQueryOptions): Promise<T | null>;
  create(data: Partial<T>): Promise<T>;
  bulkCreate(data: Partial<T>[]): Promise<T[]>;
  /** Throws `NotFoundError` when the row is missing or out of scope. */
  update(id: string, data: Partial<T>): Promise<IUpdateResult<T>>;
  delete(id: string): Promise<void>;
  runInTransaction<R>(work: () => Promise<R>): Promise<R>;
}
