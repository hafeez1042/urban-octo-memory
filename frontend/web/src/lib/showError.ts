import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { toast } from "@repo/ui/primitives/sonner";
import { ApiError } from "@/errors/ApiError";

/** Puts the server's messages under the fields of `form` they are about. The others become a toast. */
export const showError = <T extends FieldValues>(error: Error, form?: UseFormReturn<T>) => {
  const fieldErrors = error instanceof ApiError ? error.details.validationErrors : undefined;
  if (!fieldErrors) {
    toast.error(error.message);
    return;
  }
  const fields = Object.keys(form?.getValues() ?? {});
  const messages = Object.entries(fieldErrors);
  const visible = messages.filter(([field]) => fields.includes(field));
  visible.forEach(([field, [message]], index) => {
    form?.setError(field as Path<T>, { message }, { shouldFocus: index === 0 });
  });
  const others = messages.filter(([field]) => !fields.includes(field)).flatMap(([, texts]) => texts);
  if (others.length > 0) toast.error(others.join(" "));
};
