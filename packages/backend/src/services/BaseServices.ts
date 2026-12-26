import type { IQueryOptions, IQueryStringParams } from "@repo/types/lib/types";
import { NotFoundError } from "../errors/NotFoundError";
import { eventBus } from "../events/eventBus";
import type { IBaseRepository } from "../repositories/IBaseRepository";
import type { IBaseServices } from "./IBaseServices";

export interface IServiceOptions {
  /** CRUD emits `<prefix>.created`, `.updated` and `.deleted` after commit. */
  eventPrefix: string;
}

/** The payload of every entity event. The audit log records `id` and `changed`. */
export interface IEntityEvent<T = unknown> {
  id: string;
  /** Missing when the record was deleted. */
  item?: T;
  /** Names of the changed fields of an update. */
  changed?: string[];
}

/** Methods, not arrow fields: a service adds its rules in an override and calls `super`. */
export abstract class BaseServices<T extends { id: string }> implements IBaseServices<T> {
  constructor(
    protected readonly repository: IBaseRepository<T>,
    private readonly options: IServiceOptions,
  ) {}

  getPage(query: IQueryStringParams) {
    return this.repository.getPage(query);
  }

  getAll(query: IQueryOptions) {
    return this.repository.getAll(query);
  }

  async getById(id: string): Promise<T> {
    const item = await this.repository.getById(id);
    if (!item) throw new NotFoundError();
    return item;
  }

  create(data: Partial<T>): Promise<T> {
    return this.runInTransaction(async () => {
      const item = await this.repository.create(data);
      this.publish("created", { id: item.id, item });
      return item;
    });
  }

  /** For imports: one insert for all rows, one event for each. */
  bulkCreate(data: Partial<T>[]): Promise<T[]> {
    return this.runInTransaction(async () => {
      const items = await this.repository.bulkCreate(data);
      for (const item of items) this.publish("created", { id: item.id, item });
      return items;
    });
  }

  /** Saving a form without a change raises no event. */
  update(id: string, data: Partial<T>): Promise<T> {
    return this.runInTransaction(async () => {
      const { item, changed } = await this.repository.update(id, data);
      if (changed.length > 0) this.publish("updated", { id, item, changed });
      return item;
    });
  }

  delete(id: string): Promise<void> {
    return this.runInTransaction(async () => {
      await this.repository.delete(id);
      this.publish("deleted", { id });
    });
  }

  protected runInTransaction<R>(work: () => Promise<R>): Promise<R> {
    return this.repository.runInTransaction(work);
  }

  /** `publish("completed", { id, item })` becomes `order.completed`, with an entry in the audit log. */
  protected publish(action: string, event: IEntityEvent<T>): void {
    eventBus.publishAfterCommit(`${this.options.eventPrefix}.${action}`, event);
  }
}
