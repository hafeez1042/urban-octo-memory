import type { IQueryStringParams } from "./contracts/common";

export type { IFilterConditions, IQueryStringParams } from "./contracts/common";

/** Internal callers may omit paging; HTTP requests always get the default limit. */
export type IQueryOptions = Partial<IQueryStringParams>;
