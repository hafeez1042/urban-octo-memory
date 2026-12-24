import request from "supertest";
import type { IQueryOptions } from "@repo/types/lib/types";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { buildApp } from "../../src/app";

export const app = buildApp();

export const devToken = (name: string, role: string) =>
  Buffer.from(
    JSON.stringify({ externalId: name, email: `${name}@example.com`, name, roles: [role] }),
  ).toString("base64url");

/** A client signed in as `name`. Tests state who is acting. */
export const signInAs = (name: string, role: string = UserRoleEnum.MEMBER) => {
  const send = (method: "get" | "post" | "patch" | "delete") => (path: string) =>
    request(app)
      [method](`/api/v1${path}`)
      .set("Authorization", `Bearer ${devToken(name, role)}`);
  const get = send("get");
  return {
    get,
    post: send("post"),
    patch: send("patch"),
    delete: send("delete"),
    list: (path: string, query: IQueryOptions | Record<string, unknown>) =>
      get(path).query({ query: JSON.stringify(query) }),
  };
};

export const MISSING_ID = "00000000-0000-4000-8000-000000000000";
