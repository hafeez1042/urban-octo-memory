import type { Page, Route } from "@playwright/test";
import type { IAPIV1Response } from "@repo/types/lib/api";
import { ROLE_PERMISSIONS, UserRoleEnum } from "@repo/types/lib/schema/user";

const API = "**/api/v1";

const reply = (route: Route, status: number, body: Partial<IAPIV1Response>) =>
  route.fulfill({ status, json: { version: "v1", success: status < 400, requestId: "e2e", ...body } });

interface IRecord {
  id: string;
}

/** Search looks at every text field, so the mock fits any entity. */
const matches = (record: IRecord, text: string) =>
  Object.values(record).some(
    (value) => typeof value === "string" && value.toLowerCase().includes(text.toLowerCase()),
  );

export const makeId = (id: number) => `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`;

/** What the server stamps on every record. */
export const STAMPS = {
  created_at: "2026-01-05T09:00:00.000Z",
  updated_at: "2026-01-05T09:00:00.000Z",
  deleted_at: null,
  created_by: null,
  updated_by: null,
  deleted_by: null,
};

/** The worst case for a page: nothing in it tells the browser where to start a new line. */
export const LONG_TEXT = "Averyveryverylongtextwithoutanyspaces".repeat(5);

/** Answers only signed-in requests, like the real API. */
const serve = (page: Page, address: string | RegExp, answer: (route: Route) => Promise<void>) =>
  page.route(address, (route) =>
    route.request().headers().authorization?.startsWith("Bearer ")
      ? answer(route)
      : reply(route, 401, { code: "not_authorized", message: "Authentication is required." }),
  );

export const mockActor = (page: Page, role: UserRoleEnum = UserRoleEnum.MEMBER) =>
  serve(page, `${API}/me`, (route) =>
    reply(route, 200, {
      data: { id: "me", name: "E2E", email: "e2e@example.com", role, permissions: ROLE_PERMISSIONS[role] },
    }),
  );

/** Signs in as `role` without driving the sign-in page. */
export const signIn = async (page: Page, role?: UserRoleEnum) => {
  await page.addInitScript(() => sessionStorage.setItem("dev-token", "e2e"));
  await mockActor(page, role);
};

/** A small in-memory collection, e.g. at "/example-tasks", speaking the real envelope. */
export const mockCollection = async <T extends IRecord>(
  page: Page,
  path: string,
  initial: T[],
  make: (id: number, change: Partial<T>) => T,
) => {
  let records = [...initial];
  await serve(page, new RegExp(`/api/v1${path}(\\?|$)`), (route) => {
    if (route.request().method() === "POST") {
      const record = make(records.length + 100, route.request().postDataJSON() as Partial<T>);
      records = [record, ...records];
      return reply(route, 201, { data: record });
    }
    const query = JSON.parse(new URL(route.request().url()).searchParams.get("query") ?? "{}");
    const { q = "", skip = 0, limit } = query as { q?: string; skip?: number; limit: number };
    const found = records.filter((record) => matches(record, q));
    return reply(route, 200, {
      data: found.slice(skip, skip + limit),
      meta: { total: found.length, limit, skip },
    });
  });
  await serve(page, `${API}${path}/*`, (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-1);
    const method = route.request().method();
    if (!records.some((record) => record.id === id)) {
      return reply(route, 404, { code: "not_found", message: "Not found." });
    }
    if (method === "DELETE") records = records.filter((record) => record.id !== id);
    if (method === "PATCH") {
      const change = route.request().postDataJSON() as Partial<T>;
      records = records.map((record) => (record.id === id ? { ...record, ...change } : record));
    }
    return reply(route, 200, { data: records.find((record) => record.id === id) });
  });
};

export const mockFailure = (page: Page, path: string, status: number, body: Partial<IAPIV1Response>) =>
  page.route(`${API}${path}`, (route) => reply(route, status, body));

export const mockActivity = (page: Page, total: number, pageSize: number) =>
  serve(page, `${API}/audit-logs*`, (route) => {
    const query = JSON.parse(new URL(route.request().url()).searchParams.get("query") ?? "{}");
    const start = Number((query as { cursor?: string }).cursor ?? 0);
    const end = Math.min(start + pageSize, total);
    const data = Array.from({ length: end - start }, (_, index) => ({
      id: String(start + index),
      event: "user.created",
      actor_name: `Person ${start + index + 1}`,
      created_at: "2026-01-05T09:00:00.000Z",
    }));
    return reply(route, 200, { data, meta: { nextCursor: end < total ? String(end) : null } });
  });
