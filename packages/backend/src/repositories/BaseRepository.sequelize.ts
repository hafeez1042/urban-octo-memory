import { Op, type FindOptions, type Model, type ModelStatic, type WhereOptions } from "sequelize";
import type { IQueryOptions, IQueryStringParams } from "@repo/types/lib/types";
import { SYSTEM_FIELDS } from "@repo/types/lib/types.sql";
import { requestContext } from "../context/requestContext";
import { NotFoundError } from "../errors/NotFoundError";
import { ValidationError } from "../errors/ValidationError";
import { eventBus, type IDomainEvent } from "../events/eventBus";
import type { IPage } from "../services/IBaseServices";
import { cursorWhere, encodeCursor } from "../utils/sequelize/cursor";
import { buildOrder, buildWhere, type IQueryRules } from "../utils/sequelize/generateSequelizeQuery";
import type { IBaseRepository } from "./IBaseRepository";

/**
 * `offset`: page numbers and a total. The default; right for lists people browse.
 * `cursor`: next page only, newest first, no total. For large or fast-growing tables, where
 * counting and deep offsets are slow and new rows would shift the pages.
 */
export type IPaginationMode = "offset" | "cursor";

export abstract class BaseRepository<T extends { id: string; created_at: Date }>
  implements IBaseRepository<T>
{
  protected readonly pagination: IPaginationMode = "offset";
  private readonly columns: ReadonlySet<string>;

  protected constructor(protected readonly model: ModelStatic<Model>) {
    this.columns = new Set(Object.keys(model.getAttributes()));
  }

  /** The `q` search condition. `text` is already LIKE-escaped. */
  protected abstract getSearchQuery(text: string): WhereOptions;

  /**
   * Rows the current actor may touch, applied to every read, count, update and delete.
   * Return `undefined` only when every permitted role may see every row.
   */
  protected abstract getScope(): WhereOptions | undefined;

  /** Associations loaded when the caller passes `expand`. */
  protected getIncludes(): FindOptions["include"] {
    return undefined;
  }

  async getPage(query: IQueryStringParams): Promise<IPage<T>> {
    if (this.pagination === "cursor") return this.getCursorPage(query);
    if (query.cursor) throw new ValidationError({ "query.cursor": ["Use skip and limit here"] });
    const [items, total] = [await this.getAll(query), await this.count(query)];
    return { items, meta: { total, limit: query.limit, skip: query.skip ?? 0 } };
  }

  async getAll(query: IQueryOptions): Promise<T[]> {
    const rows = await this.model.findAll({
      ...this.findOptions(query),
      order: buildOrder(query, this.rules()),
      limit: query.limit,
      offset: query.skip,
    });
    return rows.map(this.toPlain);
  }

  count(query: IQueryOptions): Promise<number> {
    const { where, paranoid, transaction } = this.findOptions(query);
    return this.model.count({ where, paranoid, transaction });
  }

  async getById(id: string): Promise<T | null> {
    const row = await this.findRow(id);
    return row && this.toPlain(row);
  }

  async findOne(query: IQueryOptions): Promise<T | null> {
    const row = await this.model.findOne(this.findOptions(query));
    return row && this.toPlain(row);
  }

  async create(data: Partial<T>): Promise<T> {
    const row = await this.model.create(this.stamp(data, ["created_by", "updated_by"]), {
      transaction: requestContext.transaction(),
    });
    return this.toPlain(row);
  }

  async bulkCreate(data: Partial<T>[]): Promise<T[]> {
    const rows = await this.model.bulkCreate(
      data.map((item) => this.stamp(item, ["created_by", "updated_by"])),
      { transaction: requestContext.transaction(), validate: true },
    );
    return rows.map(this.toPlain);
  }

  async update(id: string, data: Partial<T>): Promise<T> {
    const row = await this.requireRow(id);
    const changes = this.stamp(data, ["updated_by"]);
    return this.toPlain(await row.update(changes, { transaction: requestContext.transaction() }));
  }

  delete(id: string): Promise<void> {
    return this.runInTransaction(async () => {
      const row = await this.requireRow(id);
      const transaction = requestContext.transaction();
      await row.update({ deleted_by: requestContext.actorId() }, { transaction });
      await row.destroy({ transaction });
    });
  }

  /** Joins the open transaction, or opens one and releases queued events after commit. */
  async runInTransaction<R>(work: () => Promise<R>): Promise<R> {
    if (requestContext.transaction()) return work();
    const { sequelize } = this.model;
    if (!sequelize) throw new Error("Model is not initialised");

    const pendingEvents: IDomainEvent[] = [];
    const result = await sequelize.transaction((transaction) =>
      requestContext.run({ transaction, pendingEvents }, async () => {
        const value = await work();
        await eventBus.runBeforeCommit(pendingEvents);
        return value;
      }),
    );
    pendingEvents.forEach(eventBus.dispatch);
    return result;
  }

  private async getCursorPage(query: IQueryStringParams): Promise<IPage<T>> {
    if (query.skip) throw new ValidationError({ "query.skip": ["Use cursor here"] });
    if (query.orderBy) throw new ValidationError({ "query.orderBy": ["Always newest first here"] });

    const options = this.findOptions(query);
    const clauses = [options.where ?? {}, ...(query.cursor ? [cursorWhere(query.cursor)] : [])];
    const rows = await this.model.findAll({
      ...options,
      where: { [Op.and]: clauses },
      order: [["created_at", "DESC"], ["id", "DESC"]],
      limit: query.limit + 1,
    });
    const items = rows.slice(0, query.limit).map(this.toPlain);
    const last = items.at(-1);
    const nextCursor = rows.length > query.limit && last ? encodeCursor(last) : null;
    return { items, meta: { limit: query.limit, nextCursor } };
  }

  private rules(): IQueryRules {
    return {
      columns: this.columns,
      search: (text) => this.getSearchQuery(text),
      scope: this.getScope(),
    };
  }

  private findOptions(query: IQueryOptions): FindOptions {
    return {
      where: buildWhere(query, this.rules()),
      include: query.expand ? this.getIncludes() : undefined,
      paranoid: !query.deleted,
      transaction: requestContext.transaction(),
    };
  }

  private findRow(id: string) {
    return this.model.findOne(this.findOptions({ filter: { id: { eq: id } } }));
  }

  private async requireRow(id: string) {
    const row = await this.findRow(id);
    if (!row) throw new NotFoundError();
    return row;
  }

  /** Drops caller-supplied system fields, then sets the given audit columns to the actor. */
  private stamp(data: Partial<T>, auditColumns: string[]): Record<string, unknown> {
    const system = new Set<string>(SYSTEM_FIELDS);
    const values = Object.entries(data).filter(([key]) => !system.has(key));
    const audit = auditColumns
      .filter((column) => this.columns.has(column))
      .map((column) => [column, requestContext.actorId()]);
    return Object.fromEntries([...values, ...audit]);
  }

  private toPlain = (row: Model): T => row.get({ plain: true }) as T;
}
