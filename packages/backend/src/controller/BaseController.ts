import type { RequestHandler, Response } from "express";
import type { IApiMeta, IAPIV1Response } from "@repo/types/lib/api";
import type { IQueryStringParams } from "@repo/types/lib/types";
import { requestContext } from "../context/requestContext";
import type { IBaseServices } from "../services/IBaseServices";
import type { ICRUDController } from "./ICRUDController";

const HTTP_CREATED = 201;

/** Ids arrive validated by `validate({ params: idParamSchema })` on the route. */
export abstract class BaseController<T> implements ICRUDController {
  constructor(protected readonly service: IBaseServices<T>) {}

  create: RequestHandler = async (req, res) => {
    const item = await this.service.create(req.body);
    this.v1Response(res.status(HTTP_CREATED), item);
  };

  getAll: RequestHandler = async (req, res) => {
    const { items, meta } = await this.service.getPage(req.query.query as unknown as IQueryStringParams);
    this.v1Response(res, items, meta);
  };

  getById: RequestHandler<{ id: string }> = async (req, res) => {
    this.v1Response(res, await this.service.getById(req.params.id));
  };

  update: RequestHandler<{ id: string }> = async (req, res) => {
    this.v1Response(res, await this.service.update(req.params.id, req.body));
  };

  delete: RequestHandler<{ id: string }> = async (req, res) => {
    await this.service.delete(req.params.id);
    this.v1Response(res);
  };

  protected v1Response<D>(res: Response, data?: D, meta?: IApiMeta) {
    const body: IAPIV1Response<D> = {
      version: "v1",
      success: true,
      data,
      meta,
      requestId: requestContext.requestId(),
    };
    res.json(body);
  }
}
