import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Wizard, type IWizardProps } from "../src/patterns/Wizard";

vi.stubGlobal("scrollTo", vi.fn());

type IValidate = () => boolean | Promise<boolean>;

const setup = ({
  validate,
  confirm,
  isPending = false,
}: { validate?: IValidate; confirm?: IValidate; isPending?: boolean } = {}) => {
  const handlers = { onFinish: vi.fn(), onCancel: vi.fn() };
  const props: IWizardProps = {
    steps: [
      { title: "Details", content: <input aria-label="Name" />, validate },
      { title: "Team", content: <input aria-label="Members" /> },
      { title: "Review", content: <p>All good?</p>, validate: confirm },
    ],
    finishLabel: "Create project",
    pendingLabel: "Creating…",
    isPending,
    ...handlers,
  };
  const { rerender } = render(<Wizard {...props} />);
  return { ...handlers, setPending: () => rerender(<Wizard {...props} isPending />) };
};
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
/** `count` is the second click for the browser when someone double-clicks. */
const click = (name: string | RegExp, count = 1) => fireEvent.click(button(name), { detail: count });
const isAt = (title: string) =>
  waitFor(() => expect(screen.getByRole("heading", { name: title })).toBeDefined());

describe("Wizard", () => {
  it("moves forward, back, and finishes only on the last step", async () => {
    const { onFinish } = setup();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    click("Next");
    await isAt("Team");
    expect(document.activeElement?.textContent).toBe("Team");
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
    click("Back");
    await isAt("Details");
    click("Next");
    await isAt("Team");
    click("Next");
    await isAt("Review");
    expect(onFinish).not.toHaveBeenCalled();
    click("Create project");
    await waitFor(() => expect(onFinish).toHaveBeenCalledOnce());
  });

  it("can be left from the first step", () => {
    const { onCancel } = setup();
    click("Cancel");
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("goes back to a finished step from the top, but not ahead", async () => {
    setup();
    expect(button(/Review/).disabled).toBe(true);
    click("Next");
    await isAt("Team");
    click(/Details/);
    await isAt("Details");
    expect(button(/Team/).disabled).toBe(true);
  });

  it("stays on a step that is not valid, also on the last one", async () => {
    const validate = vi.fn(() => false);
    setup({ validate });
    click("Next");
    await waitFor(() => expect(validate).toHaveBeenCalled());
    await isAt("Details");
  });

  it("does not finish while the last step is not valid", async () => {
    const confirm = vi.fn(() => false);
    const { onFinish } = setup({ confirm });
    click("Next");
    await isAt("Team");
    click("Next");
    await isAt("Review");
    click("Create project");
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("does not carry over what was typed into the field of the next step", async () => {
    setup();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Orion" } });
    click("Next");
    await isAt("Team");
    expect(screen.getByLabelText<HTMLInputElement>("Members").value).toBe("");
  });

  it("takes a double-click as one", async () => {
    const { onFinish } = setup();
    click("Next");
    await isAt("Team");
    click("Next", 2);
    click("Next");
    await isAt("Review");
    click("Create project", 2);
    await Promise.resolve();
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("waits for a slow check: nothing else happens until it is done", async () => {
    let finish: (isValid: boolean) => void = () => undefined;
    const confirm = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    const { onFinish } = setup({ confirm });
    click("Next");
    await isAt("Team");
    click("Next");
    await isAt("Review");
    click("Create project");
    click("Create project");
    click("Back");
    await isAt("Review");
    finish(true);
    await waitFor(() => expect(onFinish).toHaveBeenCalledOnce());
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("holds still while it saves", async () => {
    const { onFinish, setPending } = setup();
    click("Next");
    await isAt("Team");
    setPending();
    expect(button("Next").disabled).toBe(true);
    expect(button("Back").disabled).toBe(true);
    click(/Details/);
    await isAt("Team");
    expect(onFinish).not.toHaveBeenCalled();
  });
});
