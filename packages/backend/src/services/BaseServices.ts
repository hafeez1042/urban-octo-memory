import type { IQueryOptions, IQueryStringParams } from "@repo/types/lib/types";
import { NotFoundError } from "../errors/NotFoundError";
import { eventBus } from "../events/eventBus";
import type { IBaseRepository } from "../repositories/IBaseRepository";
import type { IBaseServices } from "./IBaseServices";

export interface IServiceOptions {
  /** CRUD emits `<prefix>.created`, `.updated` and `.deleted` after commit. */
  eventPrefix: string;
}

export abstract class BaseServices<T> implements IBaseServices<T> {
  constructor(
    protected readonly repository: IBaseRepository<T>,
    private readonly options: IServiceOptions,
  ) {}

  getPage = (query: IQueryStringParams) => this.repository.getPage(query);

  getAll = (query: IQueryOptions) => this.repository.getAll(query);

  getById = async (id: string) => {
    const item = await this.repository.getById(id);
    if (!item) throw new NotFoundError();
    return item;
  };

  create = (data: Partial<T>) =>
    this.runInTransaction(async () => {
      const item = await this.repository.create(data);
      this.publish("created", item);
      return item;
    });

  update = (id: string, data: Partial<T>) =>
    this.runInTransaction(async () => {
      const item = await this.repository.update(id, data);
      this.publish("updated", { item, changed: Object.keys(data) });
      return item;
    });

  delete = (id: string) =>
    this.runInTransaction(async () => {
      await this.repository.delete(id);
      this.publish("deleted", { id });
    });

  protected runInTransaction = <R>(work: () => Promise<R>) => this.repository.runInTransaction(work);

  protected publish = (action: string, payload: unknown) =>
    eventBus.publishAfterCommit(`${this.options.eventPrefix}.${action}`, payload);
}
