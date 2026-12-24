import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/errors/ApiError";

const MAX_RETRIES = 2;
const SERVER_ERROR = 500;

/** Retrying a refusal or a validation error cannot succeed. */
const shouldRetry = (failures: number, error: Error) => {
  const status = error instanceof ApiError ? error.details.status : 0;
  return failures < MAX_RETRIES && (status === 0 || status > SERVER_ERROR);
};

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: shouldRetry, staleTime: 10_000 }, mutations: { retry: false } },
});
