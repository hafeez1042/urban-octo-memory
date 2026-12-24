import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PermissionEnum, UserRoleEnum } from "@repo/types/src/schema/user";
import { DataState } from "@repo/ui/patterns/DataState";
import { queryClient } from "@/hooks/queryClient";
import { useMutation } from "@/hooks/useMutation";
import { useListQuery } from "@/hooks/useQuery";
import { authClient } from "@/lib/auth";
import { http } from "@/lib/http";
import { AuthProvider, useAuth } from "@/providers/AuthProvider";
import { actor, goOffline, refusal, reply, show, stubApi } from "./helpers";

const api = stubApi();

const Page = () => {
  const { actor, can, signOut } = useAuth();
  const { data, ...state } = useListQuery({
    key: ["letters"],
    load: async () => ({ items: (await http<string[]>("/letters")).data ?? [], meta: {} }),
  });
  const { save } = useMutation({
    resource: "letters",
    save: () => http("/letters", { method: "POST", body: {} }),
    successMessage: "Sent",
  });
  return (
    <>
      <p>{`Signed in as ${actor.name}`}</p>
      {can(PermissionEnum.AUDIT_LOG_READ) && <p>May read the log</p>}
      <button onClick={() => save(undefined)}>Send</button>
      <button onClick={() => void signOut()}>Sign out</button>
      <DataState {...state}>
        {data?.items.map((letter) => (
          <p key={letter}>{letter}</p>
        ))}
      </DataState>
    </>
  );
};

const open = () =>
  show(
    <AuthProvider>
      <Page />
    </AuthProvider>,
  );
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const signInPage = () => screen.findByRole("heading", { name: "Sign in" });

/** One mailbox per role. */
const answerAs = (role: UserRoleEnum) => {
  api.answer = ({ path }) =>
    path === "/me" ? actor(role, role) : reply(200, { data: [`Letter to the ${role}`] });
};
const signInAs = async (role: UserRoleEnum) => {
  answerAs(role);
  click(`Continue as ${role}`);
  await screen.findByText(`Letter to the ${role}`);
};

describe("signing in", () => {
  it("asks for it without calling the API", async () => {
    open();
    await signInPage();
    expect(api.requests).toEqual([]);
  });

  it("leaves nothing of one person for the next", async () => {
    open();
    await signInPage();
    await signInAs(UserRoleEnum.ADMIN);
    expect(screen.getByText("May read the log")).toBeDefined();
    click("Sign out");
    await signInPage();
    expect(queryClient.getQueryCache().find({ queryKey: ["letters"] })).toBeUndefined();

    api.answer = ({ path }) => (path === "/me" ? actor("member") : new Promise(() => {}));
    click("Continue as member");
    await screen.findByText("Signed in as member");
    expect(screen.getByRole("status", { name: "Loading" })).toBeDefined();
    expect(screen.queryByText(/Letter to/)).toBeNull();
    expect(screen.queryByText("May read the log")).toBeNull();
  });

  it("says why when it does not work", async () => {
    vi.spyOn(authClient, "signIn").mockRejectedValueOnce(new Error("The sign-in window was blocked"));
    open();
    await signInPage();
    click("Continue as member");
    expect(await screen.findByText("The sign-in window was blocked")).toBeDefined();
  });
});

describe("a session that has ended", () => {
  const openAsMember = async () => {
    await authClient.signIn();
    answerAs(UserRoleEnum.MEMBER);
    open();
    await screen.findByText("Letter to the member");
    api.answer = () => refusal(401, "not_authorized");
  };

  it("leads to the sign-in page, whether noticed when loading or when saving", async () => {
    await openAsMember();
    act(() => void queryClient.refetchQueries({ queryKey: ["letters"] }));
    await signInPage();
    await signInAs(UserRoleEnum.MEMBER);

    api.answer = () => refusal(401, "not_authorized");
    click("Send");
    await signInPage();
  });

  it("is not assumed when a person may not do one thing, or the server fails", async () => {
    await openAsMember();
    for (const answer of [refusal(403, "forbidden", "No"), refusal(500, "internal_error", "Broken")]) {
      api.answer = () => answer;
      click("Send");
      await waitFor(() => expect(api.requests.at(-1)?.method).toBe("POST"));
      await act(() => queryClient.refetchQueries());
      expect(screen.getByText("Signed in as member")).toBeDefined();
    }
  });
});

describe("when the person cannot be loaded", () => {
  it.each([
    [500, "internal_error"],
    [403, "forbidden"],
  ])("after %i they can try again", async (status, code) => {
    await authClient.signIn();
    api.answer = () => refusal(status, code, "Not now");
    open();
    await screen.findByText("Not now");
    answerAs(UserRoleEnum.MEMBER);
    click("Try again");
    await screen.findByText("Signed in as member");
  });

  it("they can sign out, so another account can be used", async () => {
    await authClient.signIn();
    api.answer = () => refusal(403, "forbidden", "Your account is disabled");
    open();
    await screen.findByText("Your account is disabled");
    click("Sign out");
    await signInPage();
  });

  it("because there is no connection, that is what it says", async () => {
    await authClient.signIn();
    goOffline();
    open();
    expect(await screen.findByText(/Can’t reach the server/, {}, { timeout: 5000 })).toBeDefined();
  }, 10_000);
});
