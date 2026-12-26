import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { ActionChannelEnum, requestContext } from "../context/requestContext";

const REQUEST_ID_HEADER = "X-Request-Id";
const SAFE_REQUEST_ID = /^[\w-]{1,64}$/;

export const requestContextMiddleware: RequestHandler = (req, res, next) => {
  const incoming = req.header(REQUEST_ID_HEADER);
  const requestId = incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader(REQUEST_ID_HEADER, requestId);
  requestContext.run({ requestId, channel: ActionChannelEnum.API }, next);
};
