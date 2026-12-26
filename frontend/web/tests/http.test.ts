import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/errors/ApiError";
import { authClient } from "@/lib/auth";
import { http } from "@/lib/http";
import { refusal, reply, stubApi } from "./helpers";

const api = stubApi();
const failureOf = (work: Promise<unknown>) =>
  work.then(
    () => undefined,
    (error: unknown) => error as ApiError,
  );

describe("a request", () => {
  it("carries the sign-in and the query", async () => {
    await authClient.signIn();
    await http("/notes", { query: { q: "a&b=c", limit: 20 } });
    const token = await authClient.getToken();
    expect(token).toBeTruthy();
    expect(api.requests).toEqual([
      {
        method: "GET",
        path: "/notes",
        query: { q: "a&b=c", limit: 20 },
        headers: { Authorization: `Bearer ${token}` },
        body: undefined,
      },
    ]);
  });

  it("says that its body is JSON", async () => {
    await http("/notes/1", { method: "PATCH", body: { title: null } });
    expect(api.requests).toMatchObject([
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: { title: null } },
    ]);
  });

  it("has no Authorization header when nobody is signed in", async () => {
    await http("/health");
    expect(api.requests[0]?.headers).toEqual({});
  });
});

describe("an error", () => {
  it("keeps what the API says about it", async () => {
    const validationErrors = { title: ["Enter a title"] };
    api.answer = () => reply(422, { code: "validation_failed", message: "Check it", validationErrors });
    const error = await failureOf(http("/notes"));
    expect(error).toBeInstanceOf(ApiError);
    expect(error?.message).toBe("Check it");
    expect(error?.details).toEqual({ status: 422, code: "validation_failed", validationErrors });
  });

  it.each([
    [502, "<html>Bad gateway</html>"],
    [200, "<html>Company network: please sign in</html>"],
    [200, ""],
  ])("is readable when something else than the API answers with %i", async (status, body) => {
    api.answer = () => new Response(body, { status });
    const error = await failureOf(http("/notes"));
    expect(error?.message).toBe("Something went wrong. Try again.");
    expect(error?.details.status).toBe(status);
  });

  it("says that the server cannot be reached, whether refused, cut off or too slow", async () => {
    const message = "Can’t reach the server. Check your connection and try again.";
    api.answer = () => Promise.reject(new TypeError("Failed to fetch"));
    expect(await failureOf(http("/notes"))).toMatchObject({ message, details: { status: 0 } });

    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    vi.stubGlobal("fetch", async (_address: string, { signal }: RequestInit) => signal?.throwIfAborted());
    expect(await failureOf(http("/notes"))).toMatchObject({ message, details: { status: 0 } });
    expect(timeout).toHaveBeenCalledWith(30_000);
    timeout.mockRestore();
  });

  it("is known by its code, not by its status", async () => {
    api.answer = () => refusal(401, "not_authorized");
    expect(await failureOf(http("/notes"))).toMatchObject({ isSignedOut: true, isNotFound: false });
    api.answer = () => refusal(404, "not_found");
    expect(await failureOf(http("/notes"))).toMatchObject({ isSignedOut: false, isNotFound: true });
    // A proxy in between, which knows nothing of our sign-in.
    api.answer = () => new Response("", { status: 401 });
    expect(await failureOf(http("/notes"))).toMatchObject({ isSignedOut: false });
  });
});
