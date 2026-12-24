import { requestContext } from "../context/requestContext";
import { logger } from "../helpers/logger";

export interface IDomainEvent<P = unknown> {
  name: string;
  payload: P;
  actorId: string | null;
  requestId?: string;
  occurredAt: Date;
}

type IEventHandler = (event: IDomainEvent) => void | Promise<void>;

class EventBus {
  private handlers = new Map<string, Set<IEventHandler>>();
  private beforeCommit = new Set<IEventHandler>();
  private running = new Set<Promise<void>>();

  /** `"*"` receives every event. Returns an unsubscribe function. */
  subscribe = (name: string, handler: IEventHandler) => {
    const handlers = this.handlers.get(name) ?? new Set();
    this.handlers.set(name, handlers.add(handler));
    return () => handlers.delete(handler);
  };

  /** Runs inside the transaction for every event: a failure rolls the write back. */
  subscribeBeforeCommit = (handler: IEventHandler) => {
    this.beforeCommit.add(handler);
    return () => this.beforeCommit.delete(handler);
  };

  /** Queued until the open transaction commits; dropped if it rolls back. */
  publishAfterCommit = (name: string, payload: unknown) => {
    const event: IDomainEvent = {
      name,
      payload,
      actorId: requestContext.actorId(),
      requestId: requestContext.requestId(),
      occurredAt: new Date(),
    };
    const pending = requestContext.pendingEvents();
    if (!pending) throw new Error(`"${name}" must be published inside runInTransaction`);
    pending.push(event);
  };

  reset = () => {
    this.handlers.clear();
    this.beforeCommit.clear();
  };

  runBeforeCommit = async (events: IDomainEvent[]) => {
    for (const event of events) {
      for (const handler of this.beforeCommit) await handler(event);
    }
  };

  dispatch = (event: IDomainEvent) => {
    const handlers = [...(this.handlers.get(event.name) ?? []), ...(this.handlers.get("*") ?? [])];
    for (const handler of handlers) {
      const run = Promise.resolve()
        .then(() => handler(event))
        .catch((error: unknown) => void logger.error("Event handler failed", { event: event.name, error }))
        .finally(() => this.running.delete(run));
      this.running.add(run);
    }
  };

  /** Resolves when every started handler has finished, so a shutdown loses no email or webhook. */
  idle = async () => {
    while (this.running.size > 0) await Promise.all(this.running);
  };
}

export const eventBus = new EventBus();
