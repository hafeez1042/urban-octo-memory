export interface IApiMeta {
  total?: number;
  limit?: number;
  skip?: number;
  nextCursor?: string | null;
}

export interface IAPIV1Response<T = unknown> {
  version: "v1";
  success: boolean;
  data?: T;
  message?: string;
  errors?: string[];
  code?: string;
  validationErrors?: Record<string, string[]>;
  meta?: IApiMeta;
  requestId?: string;
}
