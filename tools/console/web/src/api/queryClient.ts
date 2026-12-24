import { MutationCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/** Any change may affect any list, and everything is local, so every change reloads what is open. */
export const queryClient: QueryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
  mutationCache: new MutationCache({
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries(),
  }),
});
