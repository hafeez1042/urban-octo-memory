import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "../src/patterns/ConfirmDialog";
import { FormField } from "../src/patterns/Form";
import { FormDialog } from "../src/patterns/FormDialog";
import { RowMenu } from "../src/patterns/RowMenu";

beforeAll(() => {
  // jsdom has no layout, and the menu wants to know its size.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

const button = (name: string) => screen.getByRole("button", { name });
/** As a keyboard does it: focus first, then the key. */
const press = (element: HTMLElement, key = "Enter") => {
  element.focus();
  fireEvent.keyDown(element, { key });
};

interface IDeletingProps {
  onDelete: () => void;
  isPending?: boolean;
  isDeleted?: boolean;
}

const Deleting = ({ onDelete, isPending = false, isDeleted = false }: IDeletingProps) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <h1 tabIndex={-1}>Reports</h1>
      {!isDeleted && (
        <RowMenu
          label="Report"
          actions={[{ label: "Edit", onSelect: vi.fn() }]}
          destructive={{ label: "Delete", onSelect: () => setIsOpen(true) }}
        />
      )}
      <ConfirmDialog
        open={isOpen && !isDeleted}
        title="Delete “Report”?"
        description="It is lost."
        confirmLabel="Delete report"
        pendingLabel="Deleting…"
        isPending={isPending}
        onConfirm={onDelete}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
};

describe("RowMenu with ConfirmDialog", () => {
  const open = async () => {
    press(button("Actions for Report"));
    const items = screen.getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["Edit", "Delete"]);
    fireEvent.click(items[1] as HTMLElement);
    expect((await screen.findByRole("alertdialog")).textContent).toContain("Delete “Report”?It is lost.");
  };

  it("does nothing until it is confirmed, and gives the focus back", async () => {
    const onDelete = vi.fn();
    render(<Deleting onDelete={onDelete} />);
    await open();
    await waitFor(() => expect(document.activeElement).toBe(button("Cancel")));
    fireEvent.click(button("Cancel"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onDelete).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(button("Actions for Report")));
  });

  it("can be left with Escape", async () => {
    const onDelete = vi.fn();
    render(<Deleting onDelete={onDelete} />);
    await open();
    press(button("Cancel"), "Escape");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("stays until it has worked, cannot be confirmed twice, and then goes back to the page", async () => {
    const onDelete = vi.fn();
    const { rerender } = render(<Deleting onDelete={onDelete} />);
    await open();
    fireEvent.click(button("Delete report"));
    expect(onDelete).toHaveBeenCalledOnce();

    rerender(<Deleting onDelete={onDelete} isPending />);
    expect((button("Deleting…") as HTMLButtonElement).disabled).toBe(true);
    // Too late to cancel, so nothing pretends that it could be.
    expect((button("Cancel") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeDefined();
    // It failed: the person can try again.
    rerender(<Deleting onDelete={onDelete} />);
    expect((button("Delete report") as HTMLButtonElement).disabled).toBe(false);

    // The row is gone, and the button that opened the menu with it.
    rerender(<Deleting onDelete={onDelete} isDeleted />);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Reports"));
  });
});

const Adding = ({ onSubmit = vi.fn(), isPending = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button onClick={() => setIsOpen(true)}>Add</button>
      <FormDialog
        open={isOpen}
        title="Add server"
        submitLabel="Add server"
        pendingLabel="Adding…"
        isPending={isPending}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
        onClose={() => setIsOpen(false)}
      >
        <FormField label="Name">{(control) => <input {...control} />}</FormField>
      </FormDialog>
    </>
  );
};

describe("FormDialog", () => {
  const open = () => {
    button("Add").focus();
    fireEvent.click(button("Add"));
  };

  it("starts in the first field, and gives the focus back when it closes", async () => {
    render(<Adding />);
    open();
    expect(screen.getByRole("dialog", { name: "Add server" })).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Name")));
    press(screen.getByLabelText("Name"), "Escape");
    await waitFor(() => expect(document.activeElement).toBe(button("Add")));
  });

  it("submits, and cannot be submitted twice", () => {
    const onSubmit = vi.fn();
    const { rerender } = render(<Adding onSubmit={onSubmit} />);
    open();
    fireEvent.click(button("Add server"));
    expect(onSubmit).toHaveBeenCalledOnce();
    rerender(<Adding onSubmit={onSubmit} isPending />);
    expect((button("Adding…") as HTMLButtonElement).disabled).toBe(true);
    expect((button("Cancel") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeDefined();
  });
});
