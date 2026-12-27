import { logger } from "../helpers/logger";
import type { IEntityEvent } from "../services/BaseServices";
import type { IDomainEvent } from "./eventBus";

export const CHANGE_MESSAGE = "Data changed";

/** Names of the changed fields, never their values. */
export const logChange = ({ name, payload, actorId, requestId }: IDomainEvent) => {
  const { id, changed } = (payload ?? {}) as Partial<IEntityEvent>;
  logger.info(CHANGE_MESSAGE, { event: name, entityId: id, changed, actorId, requestId });
};
