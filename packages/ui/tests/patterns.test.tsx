import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "../src/patterns/AppShell";
import { DataState } from "../src/patterns/DataState";
import { FormActions, FormField } from "../src/patterns/Form";
import { PageHeader } from "../src/patterns/PageHeader";
import { LoadMore, Pager } from "../src/patterns/Pagination";

const show = (element: ReactElement, path = "/") =>
  render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>);
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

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
    const { rerender } = render(<DataState {...props} isLoading>Rows</DataState>);
    expect(screen.getByRole("status", { name: "Loading" })).toBeDefined();
    expect(screen.queryByText("Broken")).toBeNull();

    rerender(<DataState {...props} isLoading={false}>Rows</DataState>);
    expect(screen.getByRole("alert").textContent).toContain("Broken");
    expect(screen.queryByText("No tasks yet")).toBeNull();
    fireEvent.click(button("Try again"));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(<DataState {...props} isLoading={false} error={null}>Rows</DataState>);
    expect(screen.getByText("No tasks yet")).toBeDefined();
    expect(screen.queryByText("Rows")).toBeNull();

    rerender(<DataState {...props} isLoading={false} error={null} isEmpty={false}>Rows</DataState>);
    expect(screen.getByText("Rows")).toBeDefined();
  });
});

describe("PageHeader", () => {
  it("names the page and the browser tab, and links back", () => {
    show(<PageHeader title="Edit task" back={{ to: "/tasks", label: "Tasks" }} />);
    expect(screen.getByRole("heading", { level: 1, name: "Edit task" })).toBeDefined();
    expect(document.title).toBe("Edit task");
    expect(screen.getByRole("link", { name: "Tasks" }).getAttribute("href")).toBe("/tasks");
  });
});

describe("FormField", () => {
  const field = (props: { hint?: string; error?: string; optional?: boolean }) => {
    render(<FormField label="Title" {...props}>{(control) => <input {...control} />}</FormField>);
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
    expect(screen.getByRole("link", { name: "Cancel" }).getAttribute("href")).toBe("/tasks");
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
    show(<AppShell name="Shop" navigation={places}>Page</AppShell>, "/tasks/new");
    expect(screen.getByRole("link", { name: "Tasks" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Chats" }).getAttribute("aria-current")).toBeNull();
    const target = screen.getByRole("link", { name: "Skip to content" }).getAttribute("href");
    expect(document.querySelector(target ?? "")?.textContent).toBe("Page");
  });

  it("has no navigation when there is only one place to go", () => {
    show(<AppShell name="Shop" navigation={places.slice(0, 1)}>Page</AppShell>);
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});
