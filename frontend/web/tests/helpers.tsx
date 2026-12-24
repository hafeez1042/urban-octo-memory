import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, vi } from "vitest";
import { ROLE_PERMISSIONS, UserRoleEnum } from "@repo/types/src/schema/user";
import { Toaster } from "@repo/ui/primitives/sonner";
import { queryClient } from "@/hooks/queryClient";
import { authClient } from "@/lib/auth";

// jsdom has no layout. The toasts ask for the colour scheme, and a page for its start.
window.matchMedia = (media) => Object.assign(new EventTarget(), { media, matches: false }) as MediaQueryList;
window.scrollTo = () => {};

export interface IApiRequest {
  method: string;
  /** Without the "/api/v1" and the query. */
  path: string;
  query: Record<string, unknown>;
  headers: Record<string, string>;
  body: unknown;
}
type IAnswer = (request: IApiRequest) => Response | Promise<Response>;

export const reply = (status: number, body: object = {}) =>
  new Response(JSON.stringify({ version: "v1", success: status < 400, ...body }), { status });
export const refusal = (status: number, code: string, message = code) => reply(status, { code, message });
export const actor = (name: string, role: UserRoleEnum = UserRoleEnum.MEMBER) =>
  reply(200, { data: { id: name, name, email: "", role, permissions: ROLE_PERMISSIONS[role] } });

const readRequest = (address: string, init: RequestInit): IApiRequest => {
  const url = new URL(address, "http://localhost");
  return {
    method: init.method ?? "GET",
    path: url.pathname.replace("/api/v1", ""),
    query: JSON.parse(url.searchParams.get("query") ?? "{}") as Record<string, unknown>,
    headers: init.headers as Record<string, string>,
    body: init.body ? JSON.parse(init.body as string) : undefined,
  };
};

/** A server of one line. Give it another answer at any time; `requests` lists what it was asked. */
export const stubApi = () => {
  const api = { answer: (() => reply(200)) as IAnswer, requests: [] as IApiRequest[] };
  beforeEach(() => {
    api.requests = [];
    vi.stubGlobal("fetch", async (address: string, init: RequestInit) => {
      const request = readRequest(address, init);
      api.requests.push(request);
      return api.answer(request);
    });
  });
  afterEach(async () => {
    cleanup();
    vi.unstubAllGlobals();
    act(() => onlineManager.setOnline(true));
    queryClient.clear();
    await authClient.signOut();
  });
  return api;
};

/** What the browser does when the connection is gone: it knows, and every request fails. */
export const goOffline = () => {
  act(() => onlineManager.setOnline(false));
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
};

export const show = (page: ReactNode, address = "/") =>
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[address]}>{page}</MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  );
