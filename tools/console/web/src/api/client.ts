const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error("The console is not running. Start it again in the terminal.");
  });
  const result = (await response.json().catch(() => null)) as (T & { message?: string }) | null;
  if (!response.ok) throw new Error(result?.message ?? "Something went wrong.");
  return result as T;
};

export const client = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T = null>(path: string, body: unknown = {}) => request<T>("POST", path, body),
  patch: <T = null>(path: string, body: unknown) => request<T>("PATCH", path, body),
  delete: <T = null>(path: string) => request<T>("DELETE", path),
};
