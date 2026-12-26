import type { FieldValues, FormState } from "react-hook-form";

/** What an edit form sends. The other fields may hold what somebody else has saved in the meantime. */
export const changedFields = <T extends FieldValues>(
  input: T,
  dirtyFields: FormState<T>["dirtyFields"],
): Partial<T> =>
  Object.fromEntries(Object.entries(input).filter(([field]) => field in dirtyFields)) as Partial<T>;
