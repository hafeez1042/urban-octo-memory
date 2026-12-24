import type { IApiMeta } from "@repo/types/lib/api";
import type { IQueryOptions, IQueryStringParams } from "@repo/types/lib/types";

export interface IPage<T> {
  items: T[];
  meta: IApiMeta;
}

export interface IBaseServices<T> {
  getPage(query: IQueryStringParams): Promise<IPage<T>>;
  getAll(query: IQueryOptions): Promise<T[]>;
  getById(id: string): Promise<T>;
  create(data: Partial<T>): Promise<T>;
  bulkCreate(data: Partial<T>[]): Promise<T[]>;
  update(id: string, data: Partial<T>): Promise<T>;
  delete(id: string): Promise<void>;
}
