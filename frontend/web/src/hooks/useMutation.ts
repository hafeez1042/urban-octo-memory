import { useMutation as useBaseMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@repo/ui/primitives/sonner";
import { ApiError } from "@/errors/ApiError";

export interface IMutationConfig<TInput, TResult> {
  /** The resource whose queries are refreshed afterwards. */
  resource: string;
  save: (input: TInput) => Promise<TResult>;
  successMessage: string;
}

/** Refreshes the resource and reports the outcome. Field errors are left to the form. */
export const useMutation = <TInput, TResult>(config: IMutationConfig<TInput, TResult>) => {
  const client = useQueryClient();
  const mutation = useBaseMutation({
    mutationFn: config.save,
    onSuccess: async () => {
      toast.success(config.successMessage);
      await client.invalidateQueries({ queryKey: [config.resource] });
    },
    onError: (error) => {
      const hasFieldErrors = error instanceof ApiError && error.details.validationErrors;
      if (!hasFieldErrors) toast.error(error.message);
    },
  });
  return { save: mutation.mutate, isPending: mutation.isPending };
};
