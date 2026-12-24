import { MutationCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/** The only list that comes from the internet, so nothing waits for it. */
export const WORK_ITEMS = "work-items";

/** Any change may affect any list, and the rest is local, so every change reloads what is open. */
export const queryClient: QueryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
  mutationCache: new MutationCache({
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== WORK_ITEMS }),
  }),
});
