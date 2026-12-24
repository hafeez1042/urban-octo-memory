import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { Link, MemoryRouter, Route, Routes, useNavigate, useSearchParams } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../src/patterns/AppShell";
import { DataState } from "../src/patterns/DataState";
import { FormActions, FormField } from "../src/patterns/Form";
import { PageHeader } from "../src/patterns/PageHeader";
import { LoadMore, Pager } from "../src/patterns/Pagination";

const show = (element: ReactElement, path = "/") =>
  render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>);
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const link = (name: string) => screen.getByRole("link", { name });

// jsdom has no layout, so nothing can scroll.
const scrollTo = vi.fn();
vi.stubGlobal("scrollTo", scrollTo);
beforeEach(() => vi.clearAllMocks());

describe("Pager", () => {
  const pager = (page: number, total?: number, onPageChange = vi.fn()) => {
    show(<Pager page={page} pageSize={20} total={total} onPageChange={onPageChange} />);
    return onPageChange;
  };

  it("is not there when everything fits, or while the total is unknown", () => {
    pager(1, 20);
    pager(1);
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("starts at the first page", () => {
    const onPageChange = pager(1, 45);
    expect(screen.getByText("1–20 of 45")).toBeDefined();
    expect(button("Previous").disabled).toBe(true);
    fireEvent.click(button("Next"));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it("ends at the last page, which may be shorter", () => {
    const onPageChange = pager(3, 45);
    expect(screen.getByText("41–45 of 45")).toBeDefined();
    expect(button("Next").disabled).toBe(true);
    fireEvent.click(button("Previous"));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});

describe("LoadMore", () => {
  it("is there only when there is more, and waits for what was asked", () => {
    const onLoadMore = vi.fn();
    const { rerender } = render(<LoadMore hasMore={false} isPending={false} onLoadMore={onLoadMore} />);
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<LoadMore hasMore isPending={false} onLoadMore={onLoadMore} />);
    fireEvent.click(button("Load more"));
    expect(onLoadMore).toHaveBeenCalledOnce();
    rerender(<LoadMore hasMore isPending onLoadMore={onLoadMore} />);
    expect(button("Loading…").disabled).toBe(true);
  });
});

describe("DataState", () => {
  const empty = { title: "No tasks yet" };

  it("shows one thing at a time: loading, then an error, then empty, then the content", () => {
    const onRetry = vi.fn();
    const props = { onRetry, empty, isEmpty: true, error: { message: "Broken" } };
    const { rerender } = render(
      <DataState {...props} isLoading>
        Rows
      </DataState>,
    );
    expect(screen.getByRole("status", { name: "Loading" })).toBeDefined();
    expect(screen.queryByText("Broken")).toBeNull();

    rerender(
      <DataState {...props} isLoading={false}>
        Rows
      </DataState>,
    );
    expect(screen.getByRole("alert").textContent).toContain("Broken");
    expect(screen.queryByText("No tasks yet")).toBeNull();
    fireEvent.click(button("Try again"));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(
      <DataState {...props} isLoading={false} error={null}>
        Rows
      </DataState>,
    );
    expect(screen.getByText("No tasks yet")).toBeDefined();
    expect(screen.queryByText("Rows")).toBeNull();

    rerender(
      <DataState {...props} isLoading={false} error={null} isEmpty={false}>
        Rows
      </DataState>,
    );
    expect(screen.getByText("Rows")).toBeDefined();
  });
});

describe("PageHeader", () => {
  it("names the page and the browser tab, and links back", () => {
    show(<PageHeader title="Edit task" back={{ to: "/tasks", label: "Tasks" }} />);
    expect(screen.getByRole("heading", { level: 1, name: "Edit task" })).toBeDefined();
    expect(document.title).toBe("Edit task");
    expect(link("Tasks").getAttribute("href")).toBe("/tasks");
  });

  const ListPage = () => {
    const [params, setParams] = useSearchParams();
    return (
      <>
        <PageHeader title="Tasks" action={<Link to="/tasks/new">New task</Link>} />
        <button onClick={() => setParams({ page: "2" })}>Next</button>
        {params.get("page")}
      </>
    );
  };
  const NewPage = () => {
    const navigate = useNavigate();
    return (
      <>
        <PageHeader title="New task" />
        <button onClick={() => void navigate(-1)}>Browser back</button>
      </>
    );
  };

  it("starts at the top of a page that a link opened, and leaves the rest to the browser", () => {
    show(
      <Routes>
        <Route path="/tasks" element={<ListPage />} />
        <Route path="/tasks/new" element={<NewPage />} />
      </Routes>,
      "/tasks",
    );
    // The first page: Tab must still go to "Skip to content".
    expect(document.activeElement).toBe(document.body);
    button("Next").focus();
    fireEvent.click(button("Next"));
    expect(screen.getByText("2")).toBeDefined();
    expect(document.activeElement).toBe(button("Next"));
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.click(link("New task"));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "New task" }));
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
    fireEvent.click(button("Browser back"));
    expect(screen.getByRole("heading", { name: "Tasks" })).toBeDefined();
    expect(scrollTo).toHaveBeenCalledOnce();
  });
});

describe("FormField", () => {
  const field = (props: { hint?: string; error?: string; optional?: boolean }) => {
    render(
      <FormField label="Title" {...props}>
        {(control) => <input {...control} />}
      </FormField>,
    );
    return screen.getByLabelText(/^Title/);
  };
  const descriptionOf = (input: HTMLElement) =>
    document.getElementById(input.getAttribute("aria-describedby") ?? "")?.textContent;

  it("ties the label and the hint to the control", () => {
    const input = field({ hint: "Short and clear", optional: true });
    expect(descriptionOf(input)).toBe("Short and clear");
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(screen.getByText("(optional)")).toBeDefined();
  });

  it("announces an error in place of the hint", () => {
    const input = field({ hint: "Short and clear", error: "Enter a title" });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(descriptionOf(input)).toBe("Enter a title");
    expect(screen.getByRole("alert").textContent).toBe("Enter a title");
    expect(screen.queryByText("Short and clear")).toBeNull();
  });
});

describe("FormActions", () => {
  it("has Cancel first and the main action last, which cannot be pressed twice", () => {
    show(<FormActions submitLabel="Create" pendingLabel="Creating…" isPending cancelTo="/tasks" />);
    expect(link("Cancel").getAttribute("href")).toBe("/tasks");
    expect(button("Creating…").disabled).toBe(true);
    expect(screen.queryByText("Create")).toBeNull();
  });
});

describe("AppShell", () => {
  const places = [
    { to: "/tasks", label: "Tasks" },
    { to: "/chats", label: "Chats" },
  ];

  it("marks where you are, and lets keyboard users skip to the page", () => {
    show(
      <AppShell name="Shop" navigation={places}>
        Page
      </AppShell>,
      "/tasks/new",
    );
    expect(link("Tasks").getAttribute("aria-current")).toBe("page");
    expect(link("Chats").getAttribute("aria-current")).toBeNull();
    const target = link("Skip to content").getAttribute("href");
    expect(document.querySelector(target ?? "")?.textContent).toBe("Page");
  });

  it("shows the link of this page in the middle, when the row is wider than a phone", () => {
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(60);
    vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
      return this.textContent === "Chats" ? 300 : 200;
    });
    show(
      <AppShell name="Shop" navigation={places}>
        Page
      </AppShell>,
      "/tasks",
    );
    const row = screen.getByRole("navigation");
    expect(row.scrollLeft).toBe(180);
    fireEvent.click(link("Chats"));
    expect(row.scrollLeft).toBe(280);
    vi.restoreAllMocks();
  });

  it("has no navigation when there is only one place to go", () => {
    show(
      <AppShell name="Shop" navigation={places.slice(0, 1)}>
        Page
      </AppShell>,
    );
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("survives a page that crashes, and other pages still work", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Broken = () => {
      throw new Error("No such field");
    };
    show(
      <AppShell name="Shop" navigation={places}>
        <Routes>
          <Route path="/tasks" element={<Broken />} />
          <Route path="/chats" element="Chats are fine" />
        </Routes>
      </AppShell>,
      "/tasks",
    );
    expect(screen.getByRole("alert").textContent).toBe("Something went wrongReload");
    fireEvent.click(link("Chats"));
    expect(screen.getByText("Chats are fine")).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
    log.mockRestore();
  });
});
