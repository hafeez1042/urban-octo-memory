import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/errors/ApiError";

const MAX_RETRIES = 2;
const SERVER_ERROR = 500;

/** Retrying a refusal or a validation error cannot succeed. */
const shouldRetry = (failures: number, error: Error) => {
  const status = error instanceof ApiError ? error.details.status : 0;
  return failures < MAX_RETRIES && (status === 0 || status > SERVER_ERROR);
};

/** The session is `null` once it has ended, so after one refusal anywhere the page asks to sign in again. */
const onError = (error: Error) => {
  if (!(error instanceof ApiError && error.isSignedOut)) return;
  void queryClient.invalidateQueries({ queryKey: ["session"] });
};

/** Being offline is a failure like any other. By default a request would wait, and look like missing data. */
const networkMode = "always";

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: { networkMode, refetchOnReconnect: true, retry: shouldRetry, staleTime: 10_000 },
    mutations: { networkMode, retry: false },
  },
});
