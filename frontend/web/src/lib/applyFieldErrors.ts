import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "@/errors/ApiError";

/** Shows the server's 422 messages under the matching fields and focuses the first. */
export const applyFieldErrors = <T extends FieldValues>(error: Error, setError: UseFormSetError<T>) => {
  if (!(error instanceof ApiError)) return;
  Object.entries(error.details.validationErrors ?? {}).forEach(([field, [message]], index) => {
    setError(field as Path<T>, { message }, { shouldFocus: index === 0 });
  });
};
