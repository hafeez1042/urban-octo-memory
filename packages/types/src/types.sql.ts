export interface IBaseAttributes<I = string> {
  id: I;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
}

export interface ISoftDeleteAttributes {
  deleted_at: Date | null;
  deleted_by: string | null;
}

/** Stamped by the server; never accepted from a client. */
export const SYSTEM_FIELDS = [
  "id",
  "created_at",
  "updated_at",
  "deleted_at",
  "created_by",
  "updated_by",
  "deleted_by",
] as const;

/** An entity as it arrives over HTTP: dates are ISO strings. */
export type ISerialized<T> = {
  [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K];
};
