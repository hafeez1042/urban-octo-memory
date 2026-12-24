import request from "supertest";
import express, { type Router } from "express";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { requestContext } from "@repo/backend/lib/context/requestContext";
import { authorizationMiddleware } from "@repo/backend/lib/middleware/authorization.middleware";
import { PermissionEnum, ROLE_PERMISSIONS, UserRoleEnum } from "@repo/types/lib/schema/user";
import { app, MISSING_ID, signInAs } from "../helpers/client";

/** Routes without a permission. Adding one is a decision: everyone who can sign in may call it. */
const FOR_EVERYONE_SIGNED_IN = ["get /me"];
const FOR_EVERYONE = ["get /health", "get /health/ready"];

type IMethod = "get" | "post" | "patch" | "put" | "delete";
interface IRoute {
  method: IMethod;
  path: string;
}
interface ILayer {
  route?: { path: string; methods: Partial<Record<IMethod, boolean>> };
  handle: unknown;
}

/** Express does not keep the path of `use("/orders", router)`, so it is noted while the app builds itself. */
const readRoutes = async (): Promise<IRoute[]> => {
  const mounts = new Map<unknown, string>();
  const prototype = express.Router.prototype as { use: (...args: unknown[]) => unknown };
  const { use } = prototype;
  const spy = vi.spyOn(prototype, "use").mockImplementation(function (this: unknown, ...args: unknown[]) {
    if (typeof args[0] === "string") for (const handler of args.slice(1)) mounts.set(handler, args[0]);
    return use.apply(this, args);
  });
  vi.resetModules();
  const { routes } = (await import("../../src/routes/index.js")) as { routes: Router };
  spy.mockRestore();

  const collect = (router: Router, prefix: string): IRoute[] =>
    (router.stack as ILayer[]).flatMap(({ route, handle }) => {
      if (!route) return mounts.has(handle) ? collect(handle as Router, prefix + mounts.get(handle)) : [];
      const path = `${prefix}${route.path === "/" ? "" : route.path}`.replaceAll(/:\w+/g, MISSING_ID);
      return Object.keys(route.methods).map((method) => ({ method: method as IMethod, path }));
    });
  return collect(routes, "");
};

let all: IRoute[];
beforeAll(async () => {
  all = await readRoutes();
});

describe("every route", () => {
  const refusalsOf = async (
    exceptions: string[],
    send: (route: IRoute) => PromiseLike<{ status: number }>,
  ) => {
    const results: Record<string, number> = {};
    for (const route of all) {
      const name = `${route.method} ${route.path}`;
      if (!exceptions.includes(name)) results[name] = (await send(route)).status;
    }
    return results;
  };

  it("is found by this test, also below another router", () => {
    const names = all.map(({ method, path }) => `${method} ${path}`);
    expect(names).toEqual(
      expect.arrayContaining([...FOR_EVERYONE, ...FOR_EVERYONE_SIGNED_IN, "get /audit-logs"]),
    );
  });

  it("refuses a call without a sign-in", async () => {
    const results = await refusalsOf(FOR_EVERYONE, ({ method, path }) =>
      request(app)[method](`/api/v1${path}`),
    );
    expect(results).toEqual(Object.fromEntries(Object.keys(results).map((name) => [name, 401])));
  });

  it("refuses a person without any permission, before it looks at the input", async () => {
    const original = ROLE_PERMISSIONS[UserRoleEnum.VIEWER];
    ROLE_PERMISSIONS[UserRoleEnum.VIEWER] = [];
    try {
      const nobody = signInAs("nobody", UserRoleEnum.VIEWER);
      const send = ({ method, path }: IRoute) => nobody[method as "get"](path);
      const results = await refusalsOf([...FOR_EVERYONE, ...FOR_EVERYONE_SIGNED_IN], send);
      expect(results).toEqual(Object.fromEntries(Object.keys(results).map((name) => [name, 403])));
    } finally {
      ROLE_PERMISSIONS[UserRoleEnum.VIEWER] = original;
    }
  });
});

describe("the permission check", () => {
  const [first, second] = [PermissionEnum.AUDIT_LOG_READ, "other.write" as PermissionEnum];
  const check = async (
    requirement: Parameters<typeof authorizationMiddleware>[0],
    permissions?: PermissionEnum[],
  ) => {
    const next = vi.fn();
    const call = async () =>
      authorizationMiddleware(requirement)({ method: "GET", originalUrl: "/x" } as never, {} as never, next);
    const actor = permissions && ({ id: "1", permissions } as never);
    const outcome = await requestContext.run({ actor }, call).then(
      () => "allowed",
      (error: { code: string }) => error.code,
    );
    expect(next).toHaveBeenCalledTimes(outcome === "allowed" ? 1 : 0);
    return outcome;
  };
  afterEach(() => void vi.restoreAllMocks());

  it("needs every permission it names, not one of them", async () => {
    expect(await check([first, second], [first, second])).toBe("allowed");
    expect(await check([first, second], [first])).toBe("forbidden");
    expect(await check([first], [])).toBe("forbidden");
  });

  it("refuses when nothing is required, because that is a mistake in the code", async () => {
    expect(await check([] as never, [first])).toBe("forbidden");
  });

  it.each([false, undefined, null, 1, "yes", {}])(
    "takes only true from a condition, not %j",
    async (answer) => {
      expect(await check(() => answer as boolean, [first])).toBe("forbidden");
      expect(await check(async () => answer as boolean, [first])).toBe("forbidden");
      expect(await check(async () => true, [first])).toBe("allowed");
    },
  );

  it("asks for a sign-in when there is nobody", async () => {
    expect(await check([first])).toBe("not_authorized");
    expect(await check(() => true)).toBe("not_authorized");
  });
});

describe("roles", () => {
  it("give exactly these permissions", async () => {
    const permissionsOf = async (role: string) =>
      (await signInAs(role, role).get("/me")).body.data.permissions.sort();
    expect(await permissionsOf(UserRoleEnum.ADMIN)).toEqual(Object.values(PermissionEnum).sort());
    for (const role of [UserRoleEnum.MEMBER, UserRoleEnum.VIEWER]) {
      expect(await permissionsOf(role)).toEqual([...ROLE_PERMISSIONS[role]].sort());
      expect(await permissionsOf(role)).not.toContain(PermissionEnum.AUDIT_LOG_READ);
    }
  });
});
