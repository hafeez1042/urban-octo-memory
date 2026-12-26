import { useEffect, useRef } from "react";
import { useMutation as useBaseMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@repo/ui/primitives/sonner";
import { showError } from "@/lib/showError";

export interface IMutationConfig<TInput, TResult> {
  /** The resource whose queries are refreshed afterwards. */
  resource: string;
  save: (input: TInput) => Promise<TResult>;
  successMessage: string;
}

export interface ISaveOptions<TResult> {
  onSuccess?: (result: TResult) => void;
  /** Replaces the message while the page is open, e.g. to put it under a field of its form. */
  onError?: (error: Error) => void;
}

const useIsOpen = () => {
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  return isOpen;
};

/** Refreshes the resource and reports the outcome. */
export const useMutation = <TInput, TResult>(config: IMutationConfig<TInput, TResult>) => {
  const client = useQueryClient();
  const isOpen = useIsOpen();
  const mutation = useBaseMutation({
    mutationFn: ({ input }: { input: TInput; onError?: (error: Error) => void }) => config.save(input),
    onSuccess: async () => {
      toast.success(config.successMessage);
      await client.invalidateQueries({ queryKey: [config.resource] });
    },
    // Someone who has left the page must still hear that it was not saved.
    onError: (error, { onError }) => (isOpen.current && onError ? onError(error) : showError(error)),
  });
  const save = (input: TInput, { onSuccess, onError }: ISaveOptions<TResult> = {}) =>
    mutation.mutate({ input, onError }, { onSuccess });
  return { save, isPending: mutation.isPending };
};
