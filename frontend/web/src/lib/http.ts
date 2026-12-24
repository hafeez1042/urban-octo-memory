import type { IAPIV1Response } from "@repo/types/src/api";
import { ApiError } from "@/errors/ApiError";
import { authClient } from "./auth";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api/v1";
const TIMEOUT_MS = 30_000;
const NETWORK_MESSAGE = "Can’t reach the server. Check your connection and try again.";

export interface IRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  query?: object;
}

const buildUrl = (path: string, query?: object) =>
  `${API_BASE_URL}${path}${query ? `?${new URLSearchParams({ query: JSON.stringify(query) })}` : ""}`;

/** The only place that talks to the network. Services call it; components never do. */
export const http = async <T>(path: string, options: IRequestOptions = {}): Promise<IAPIV1Response<T>> => {
  const token = await authClient.getToken();
  const response = await fetch(buildUrl(path, options.query), {
    method: options.method ?? "GET",
    headers: {
      ...(options.body !== undefined && { "Content-Type": "application/json" }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => {
    throw new ApiError(NETWORK_MESSAGE, { status: 0 });
  });

  const payload = (await response.json().catch(() => null)) as IAPIV1Response<T> | null;
  if (!response.ok || !payload?.success) {
    throw new ApiError(payload?.message ?? "Something went wrong. Try again.", {
      status: response.status,
      code: payload?.code,
      validationErrors: payload?.validationErrors,
    });
  }
  return payload;
};
