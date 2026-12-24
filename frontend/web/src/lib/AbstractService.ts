import type { IApiMeta } from "@repo/types/src/api";
import type { IQueryOptions } from "@repo/types/src/types";
import type { ISerialized } from "@repo/types/src/types.sql";
import { http } from "./http";

export interface IPage<T> {
  items: T[];
  meta: IApiMeta;
}

export abstract class AbstractService<T, TCreate = never, TUpdate = Partial<TCreate>> {
  protected constructor(protected readonly path: string) {}

  getPage = async (query: IQueryOptions): Promise<IPage<ISerialized<T>>> => {
    const { data = [], meta = {} } = await http<ISerialized<T>[]>(this.path, { query });
    return { items: data, meta };
  };

  getById = (id: string) => this.one(`${this.path}/${encodeURIComponent(id)}`);

  create = (body: TCreate) => this.one(this.path, { method: "POST", body });

  update = (id: string, body: TUpdate) =>
    this.one(`${this.path}/${encodeURIComponent(id)}`, { method: "PATCH", body });

  delete = async (id: string) => {
    await http(`${this.path}/${encodeURIComponent(id)}`, { method: "DELETE" });
  };

  private one = async (path: string, options?: Parameters<typeof http>[1]) =>
    (await http<ISerialized<T>>(path, options)).data as ISerialized<T>;
}
