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
      <input aria-label="Reply" />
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
const signInDialog = () => screen.findByRole("dialog", { name: "Your session has ended" });
const replyBox = () => screen.getByLabelText<HTMLInputElement>("Reply");

/** One mailbox per role. `delay`: after how long the API says who signed in. */
const answerAs = (role: UserRoleEnum, delay = 0) => {
  api.answer = async ({ path }) => {
    if (path !== "/me") return reply(200, { data: [`Letter to the ${role}`] });
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    return actor(role, role);
  };
};
const signInAs = async (role: UserRoleEnum, delay?: number) => {
  answerAs(role, delay);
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

  it("leaves the page open with what was typed, whether noticed when loading or when saving", async () => {
    await openAsMember();
    fireEvent.change(replyBox(), { target: { value: "Typed for an hour" } });
    const refresh = () => act(() => void queryClient.refetchQueries({ queryKey: ["letters"] }));
    for (const notice of [refresh, () => click("Send")]) {
      api.answer = () => refusal(401, "not_authorized");
      notice();
      await signInDialog();
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
      await signInDialog();

      await signInAs(UserRoleEnum.MEMBER);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(replyBox().value).toBe("Typed for an hour");
    }
  });

  it.each([
    ["at once", 0],
    ["only after their letters", 50],
  ])("leaves nothing for somebody else, whose name arrives %s", async (_, delay) => {
    await openAsMember();
    fireEvent.change(replyBox(), { target: { value: "Private" } });
    click("Send");
    await signInDialog();
    const seen: string[] = [];
    const watcher = new MutationObserver(() => seen.push(document.body.textContent));
    watcher.observe(document.body, { childList: true, subtree: true, characterData: true });
    await signInAs(UserRoleEnum.ADMIN, delay);
    watcher.disconnect();
    expect(screen.getByText("Signed in as admin")).toBeDefined();
    expect(seen.filter((text) => /as member.*to the admin|as admin.*to the member/.test(text))).toEqual([]);
    expect(replyBox().value).toBe("");
    expect(screen.queryByText("Letter to the member")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("stays ended, with the page open, while the person cannot be loaded", async () => {
    await openAsMember();
    fireEvent.change(replyBox(), { target: { value: "Typed for an hour" } });
    click("Send");
    await signInDialog();
    for (const answer of [refusal(500, "internal_error", "Not now"), refusal(401, "not_authorized")]) {
      const before = api.requests.length;
      api.answer = () => answer;
      click("Continue as member");
      await waitFor(() => expect(api.requests.length).toBeGreaterThan(before));
      if (answer.status === 500) await screen.findByText("Not now");
      await signInDialog();
    }
    await signInAs(UserRoleEnum.MEMBER);
    expect(replyBox().value).toBe("Typed for an hour");
  });

  it("shows what could not be loaded without it, once the person is back", async () => {
    await openAsMember();
    queryClient.removeQueries({ queryKey: ["letters"] });
    click("Send");
    await signInDialog();
    await signInAs(UserRoleEnum.MEMBER);
    expect(screen.queryByRole("alert")).toBeNull();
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
