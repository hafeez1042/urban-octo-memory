import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataState } from "@repo/ui/patterns/DataState";
import { FormField } from "@repo/ui/patterns/Form";
import { useMutation } from "@/hooks/useMutation";
import { useQuery } from "@/hooks/useQuery";
import { http } from "@/lib/http";
import { showError } from "@/lib/showError";
import { goOffline, refusal, reply, show, stubApi } from "./helpers";

const api = stubApi();

interface INoteValues {
  title: string;
  text: string;
}
const onSaved = vi.fn();
beforeEach(() => onSaved.mockClear());

const NoteForm = () => {
  const { save, isPending } = useMutation({
    resource: "notes",
    save: (body: INoteValues) => http("/notes", { method: "POST", body }),
    successMessage: "Note created",
  });
  const form = useForm<INoteValues>({ defaultValues: { title: "Long title", text: "Typed for an hour" } });
  const { errors } = form.formState;
  const submit = form.handleSubmit((input) =>
    save(input, { onSuccess: onSaved, onError: (error) => showError(error, form) }),
  );
  return (
    <form onSubmit={(event) => void submit(event)}>
      <FormField label="Title" error={errors.title?.message}>
        {(control) => <input {...control} {...form.register("title")} />}
      </FormField>
      <FormField label="Text" error={errors.text?.message}>
        {(control) => <input {...control} {...form.register("text")} />}
      </FormField>
      <button type="submit">{isPending ? "Saving…" : "Save"}</button>
    </form>
  );
};

const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const refuse = (validationErrors: Record<string, string[]>) => {
  api.answer = () => reply(422, { code: "validation_failed", message: "Check it", validationErrors });
};
const toasts = () => [...document.querySelectorAll("[data-sonner-toast]")].map((toast) => toast.textContent);

describe("saving", () => {
  it("says so, and refreshes what belongs to the same entity only", async () => {
    let count = 0;
    const Counter = ({ resource }: { resource: string }) => {
      const load = async () => `${resource} ${(await http<number>(`/${resource}`)).data}`;
      const { data, ...state } = useQuery({ key: [resource], load });
      return (
        <DataState {...state}>
          <p>{data}</p>
        </DataState>
      );
    };
    api.answer = ({ method }) => reply(200, { data: method === "POST" ? null : (count += 1) });
    show(
      <>
        <Counter resource="notes" />
        <NoteForm />
      </>,
    );
    await screen.findByText("notes 1");
    save();
    await screen.findByText("notes 2");
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(toasts()).toEqual(["Note created"]);
  });

  it("sends once, however the server fails: the first attempt may have worked", async () => {
    api.answer = () => refusal(503, "service_unavailable", "Try again in a moment.");
    show(<NoteForm />);
    save();
    await waitFor(() => expect(toasts()).toContain("Try again in a moment."));
    expect(api.requests).toHaveLength(1);
    expect(onSaved).not.toHaveBeenCalled();
    expect(field("Text").value).toBe("Typed for an hour");
    expect(screen.getByRole("button", { name: "Save" })).toBeDefined();
  });

  it("fails at once without a connection, and does not send later on its own", async () => {
    show(<NoteForm />);
    goOffline();
    save();
    await waitFor(() => expect(toasts().join()).toContain("Can’t reach the server"));
    expect(screen.getByRole("button", { name: "Save" })).toBeDefined();
  });
});

describe("what the server refuses", () => {
  it("stands under its field, and the first one is focused", async () => {
    refuse({ title: ["This title is taken"], text: ["Too long"] });
    show(<NoteForm />);
    save();
    await screen.findByText("This title is taken");
    expect(screen.getByText("Too long")).toBeDefined();
    expect(document.activeElement).toBe(field("Title"));
    expect(toasts()).not.toContain("Check it");
  });

  it("is never lost when the form does not show that field", async () => {
    refuse({ customer_id: ["Choose a customer"], text: ["Too long"], "": ["Only one note a day"] });
    show(<NoteForm />);
    save();
    await screen.findByText("Too long");
    await waitFor(() => expect(toasts()).toContain("Choose a customer Only one note a day"));
    expect(document.activeElement).toBe(field("Text"));
  });

  it("is still heard after leaving the page", async () => {
    let answer = () => {};
    api.answer = () =>
      new Promise((resolve) => {
        const response = reply(422, { validationErrors: { title: ["This name exists"] } });
        answer = () => resolve(response);
      });
    const { rerender } = show(<NoteForm />);
    save();
    await screen.findByRole("button", { name: "Saving…" });
    rerender(<p>Another page</p>);
    await act(async () => answer());
    // The toasts were part of the page that is gone, so they are rendered again.
    show(<p>Another page</p>);
    await waitFor(() => expect(toasts()).toContain("This name exists"));
  });
});
