import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { Transaction } from "sequelize";
import type { IActor, PermissionEnum } from "@repo/types/lib/schema/user";
import type { IDomainEvent } from "../events/eventBus";

export enum ActionChannelEnum {
  API = "api",
  JOB = "job",
  SYSTEM = "system",
}

export interface IRequestContext {
  requestId: string;
  channel: ActionChannelEnum;
  actor?: IActor;
  transaction?: Transaction;
  pendingEvents?: IDomainEvent[];
}

const storage = new AsyncLocalStorage<IRequestContext>();

const current = () => storage.getStore();

export const requestContext = {
  run: <R>(context: Partial<IRequestContext>, fn: () => R): R =>
    storage.run(
      { requestId: randomUUID(), channel: ActionChannelEnum.SYSTEM, ...current(), ...context },
      fn,
    ),
  requestId: () => current()?.requestId,
  channel: () => current()?.channel ?? ActionChannelEnum.SYSTEM,
  actor: () => current()?.actor,
  actorId: () => current()?.actor?.id ?? null,
  can: (permission: PermissionEnum) => current()?.actor?.permissions.includes(permission) ?? false,
  transaction: () => current()?.transaction,
  pendingEvents: () => current()?.pendingEvents,
  setActor: (actor: IActor) => {
    const store = current();
    if (!store) throw new Error("setActor called outside a request context");
    store.actor = actor;
  },
};
