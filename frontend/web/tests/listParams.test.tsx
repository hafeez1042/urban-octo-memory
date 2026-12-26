import { act, fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, useLocation, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useClampedPage, useListParams } from "@/hooks/useListParams";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

let total: number | undefined;
let addresses: string[];
const NoteList = () => {
  const { search, text, setText, page, setPage } = useListParams();
  const navigate = useNavigate();
  const { pathname, search: query } = useLocation();
  addresses.push(pathname + query);
  useClampedPage({ page, setPage, pageSize: 10, total });
  return (
    <>
      <input aria-label="Search" value={text} onChange={(event) => setText(event.target.value)} />
      <p>{`search=${search} page=${page}`}</p>
      <button onClick={() => setPage(page + 1)}>Next</button>
      <button onClick={() => setPage(1)}>First</button>
      <button onClick={() => void navigate(-1)}>Back</button>
      <Link to="/notes">All</Link>
    </>
  );
};
const open = (...entries: string[]) => {
  addresses = [];
  render(
    <MemoryRouter initialEntries={entries}>
      <NoteList />
    </MemoryRouter>,
  );
};
const box = () => screen.getByLabelText<HTMLInputElement>("Search");
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByText(name));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const address = () => addresses.at(-1);
const state = () => screen.getByText(/^search=/).textContent;
beforeEach(() => {
  total = undefined;
});

describe("the address", () => {
  it.each(["", "?page=0", "?page=-3", "?page=abc", "?page=1.7", "?page=Infinity"])(
    "opens the first page for %j",
    (query) => {
      open(`/notes${query}`);
      expect(state()).toBe("search= page=1");
    },
  );

  it("holds the page, and nothing for the first one", () => {
    open("/notes?q=tea&tab=open");
    click("Next");
    expect(address()).toBe("/notes?q=tea&tab=open&page=2");
    click("First");
    expect(address()).toBe("/notes?q=tea&tab=open");
  });
});

describe("typing", () => {
  it("searches once, after a pause, from the first page, and leaves other parameters alone", () => {
    open("/notes?tab=open&page=3");
    for (const text of ["t", "te", "tea"]) {
      type(text);
      wait(200);
    }
    expect(state()).toBe("search= page=3");
    wait(100);
    expect(address()).toBe("/notes?tab=open&q=tea");
    expect(new Set(addresses)).toEqual(new Set(["/notes?tab=open&page=3", "/notes?tab=open&q=tea"]));
  });

  it("is not a step for Back", () => {
    open("/start", "/notes");
    type("tea");
    wait(300);
    click("Back");
    expect(address()).toBe("/start");
  });

  it("goes on undisturbed while an earlier search arrives", () => {
    open("/notes");
    type("tea");
    wait(299);
    type("tea p");
    wait(299);
    type("tea pot");
    expect(box().value).toBe("tea pot");
    wait(300);
    expect([box().value, state()]).toEqual(["tea pot", "search=tea pot page=1"]);
  });

  it("keeps a letter typed in the very moment the search starts", () => {
    open("/notes");
    type("tea");
    act(() => {
      vi.advanceTimersByTime(300);
      type("tea p");
    });
    expect(box().value).toBe("tea p");
  });

  it("can be taken back to the whole list", () => {
    open("/notes?q=tea");
    type("");
    wait(300);
    expect(address()).toBe("/notes");
  });
});

describe("the search box", () => {
  it("follows Back and links", () => {
    open("/notes?q=tea", "/notes?q=coffee");
    expect(box().value).toBe("coffee");
    click("Back");
    expect(box().value).toBe("tea");
    wait(1000);
    expect(address()).toBe("/notes?q=tea");

    click("All");
    expect(box().value).toBe("");
    wait(1000);
    expect(address()).toBe("/notes");
  });
});

describe("a page that no longer exists", () => {
  it("becomes the last one, and Back does not return to it", () => {
    total = 21;
    open("/start", "/notes?q=tea&page=9");
    expect(address()).toBe("/notes?q=tea&page=3");
    click("Back");
    expect(address()).toBe("/start");
  });

  it("is left alone while the total is unknown", () => {
    open("/notes?page=9");
    expect(state()).toBe("search= page=9");
  });

  it("is the first one when nothing is left", () => {
    total = 0;
    open("/notes?page=2");
    expect(address()).toBe("/notes");
  });
});
