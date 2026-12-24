import type { IBaseAttributes, ISoftDeleteAttributes } from "../types.sql";

export interface IExampleTask extends IBaseAttributes, ISoftDeleteAttributes {
  title: string;
  description: string;
  completed: boolean;
}
