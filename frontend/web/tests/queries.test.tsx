import { focusManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataState } from "@repo/ui/patterns/DataState";
import { LoadMore, Pager } from "@repo/ui/patterns/Pagination";
import { queryClient } from "@/hooks/queryClient";
import { useCursorQuery, useListQuery, useQuery } from "@/hooks/useQuery";
import { AbstractService } from "@/lib/AbstractService";
import { goOffline, refusal, reply, show, stubApi } from "./helpers";

interface INote {
  id: string;
  title: string;
}
class NoteService extends AbstractService<INote> {
  constructor() {
    super("/notes");
  }
}
const noteService = new NoteService();
const api = stubApi();
afterEach(() => vi.useRealTimers());

const note = (title: string) => ({ id: title, title });
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const title = () => screen.getByLabelText<HTMLInputElement>("Title");
const isLoading = () => screen.queryByRole("status", { name: "Loading" }) !== null;
const Rows = ({ items }: { items: INote[] }) => items.map(({ id, title }) => <p key={id}>Row {title}</p>);
const rows = () => screen.queryAllByText(/^Row /).map((row) => row.textContent?.replace("Row ", ""));

const Form = () => {
  const { data, ...state } = useQuery({ key: ["notes", "1"], load: () => noteService.getById("1") });
  return (
    <DataState {...state} onRetry={state.retry}>
      <input aria-label="Title" defaultValue={data?.title ?? "EMPTY"} />
    </DataState>
  );
};

describe("one record", () => {
  it("shows an error instead of an empty form when there is no connection", async () => {
    goOffline();
    show(<Form />);
    expect(isLoading()).toBe(true);
    expect(await screen.findByText(/Can’t reach the server/, {}, { timeout: 5000 })).toBeDefined();
    expect(screen.queryByLabelText("Title")).toBeNull();
  }, 10_000);

  it("leaves what someone is typing alone when a refresh fails", async () => {
    api.answer = () => reply(200, { data: note("Saved") });
    show(<Form />);
    await waitFor(() => expect(title().value).toBe("Saved"));
    fireEvent.change(title(), { target: { value: "Typed for an hour" } });

    for (const status of [500, 403, 404]) {
      api.answer = () => refusal(status, "x");
      await act(() => queryClient.refetchQueries());
      expect(queryClient.getQueryState(["notes", "1"])?.status).toBe("error");
      expect(title().value).toBe("Typed for an hour");
    }
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is loaded again when the page is opened again, never shown from an old copy", async () => {
    api.answer = () => reply(200, { data: note("Old") });
    const { unmount } = show(<Form />);
    await waitFor(() => expect(title().value).toBe("Old"));
    unmount();
    await waitFor(() => expect(queryClient.getQueryCache().getAll()).toEqual([]));

    api.answer = () => reply(200, { data: note("Changed by a colleague") });
    show(<Form />);
    expect(isLoading()).toBe(true);
    await waitFor(() => expect(title().value).toBe("Changed by a colleague"));
  });

  it("is refreshed when the person comes back to the window", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    api.answer = () => reply(200, { data: note("Saved") });
    show(<Form />);
    await waitFor(() => title());
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(api.requests).toHaveLength(2));
    focusManager.setFocused(undefined);
  });

  it.each([
    [403, 1],
    [404, 1],
    [422, 1],
    [500, 1],
    [502, 3],
    [503, 3],
  ])("after %i is asked for %i time(s) before the error shows", async (status, times) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    api.answer = () => refusal(status, "x", `Refused ${status}`);
    show(<Form />);
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    await screen.findByText(`Refused ${status}`);
    expect(api.requests).toHaveLength(times);
    fireEvent.click(button("Try again"));
    await waitFor(() => expect(api.requests.length).toBeGreaterThan(times));
  });
});

describe("a list", () => {
  const PAGE_SIZE = 2;
  const Notes = () => {
    const [page, setPage] = useState(1);
    const query = { limit: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE };
    const { data, total, ...state } = useListQuery({
      key: ["notes", "list", query],
      load: () => noteService.getPage(query),
    });
    return (
      <DataState {...state} onRetry={state.retry}>
        <p>Total {String(total)}</p>
        <Rows items={data?.items ?? []} />
        <Pager page={page} pageSize={PAGE_SIZE} total={data?.meta.total} onPageChange={setPage} />
      </DataState>
    );
  };
  const page = (...titles: string[]) => reply(200, { data: titles.map(note), meta: { total: 4 } });

  it("keeps its rows until the next page is there", async () => {
    api.answer = () => page("a", "b");
    show(<Notes />);
    await waitFor(() => expect(rows()).toEqual(["a", "b"]));
    expect(screen.getByText("Total 4")).toBeDefined();

    let answer = () => {};
    api.answer = () =>
      new Promise((resolve) => {
        answer = () => resolve(page("c", "d"));
      });
    fireEvent.click(button("Next"));
    expect(screen.getByText("3–4 of 4")).toBeDefined();
    expect([rows(), isLoading()]).toEqual([["a", "b"], false]);
    // The visible total is of the former page. Going by it could send the person to another page.
    expect(screen.getByText("Total undefined")).toBeDefined();
    await waitFor(() => expect(api.requests[1]?.query).toEqual({ limit: 2, skip: 2 }));
    await act(async () => answer());
    await waitFor(() => expect(rows()).toEqual(["c", "d"]));
  });

  it("shows the error of a page that did not load, not the rows of another one", async () => {
    api.answer = () => page("a", "b");
    show(<Notes />);
    await waitFor(() => expect(rows()).toHaveLength(2));
    api.answer = () => refusal(500, "internal_error", "Broken");
    fireEvent.click(button("Next"));
    expect(await screen.findByText("Broken")).toBeDefined();
    expect(rows()).toEqual([]);
  });

  it("does not say “nothing found” while a new search is running", async () => {
    api.answer = () => reply(200, { data: [], meta: { total: 4 } });
    show(<Notes />);
    await screen.findByText("1–2 of 4");
    api.answer = () => new Promise(() => {});
    fireEvent.click(button("Next"));
    expect(isLoading()).toBe(true);
  });
});

describe("a list that grows", () => {
  const Feed = () => {
    const { items, hasMore, isLoadingMore, loadMore, ...state } = useCursorQuery({
      key: ["feed"],
      load: (cursor) => noteService.getPage({ limit: 2, cursor }),
    });
    return (
      <DataState {...state} onRetry={state.retry}>
        <Rows items={items} />
        <LoadMore hasMore={hasMore} isPending={isLoadingMore} onLoadMore={loadMore} />
      </DataState>
    );
  };

  it("keeps its rows when loading more fails, says so, and can try again", async () => {
    api.answer = () => reply(200, { data: [note("a")], meta: { nextCursor: "after-a" } });
    show(<Feed />);
    await waitFor(() => expect(rows()).toEqual(["a"]));

    api.answer = () => refusal(500, "internal_error", "Broken");
    fireEvent.click(button("Load more"));
    expect(await screen.findByText("Broken")).toBeDefined();
    expect(rows()).toEqual(["a"]);

    api.answer = () => reply(200, { data: [note("b")], meta: { nextCursor: null } });
    fireEvent.click(button("Load more"));
    await waitFor(() => expect(rows()).toEqual(["a", "b"]));
    expect(api.requests.map(({ query }) => query.cursor)).toEqual([undefined, "after-a", "after-a"]);
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("shows an error when nothing has loaded yet", async () => {
    api.answer = () => refusal(403, "forbidden", "No permission");
    show(<Feed />);
    expect(await screen.findByText("No permission")).toBeDefined();
  });
});
