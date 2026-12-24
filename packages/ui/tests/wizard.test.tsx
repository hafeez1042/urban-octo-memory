import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Wizard } from "../src/patterns/Wizard";

vi.stubGlobal("scrollTo", vi.fn());

const setup = (validate = () => true) => {
  const handlers = { onFinish: vi.fn(), onCancel: vi.fn() };
  render(
    <Wizard
      steps={[
        { title: "Details", content: <p>First</p>, validate },
        { title: "Review", content: <p>Second</p> },
      ]}
      finishLabel="Create project"
      pendingLabel="Creating…"
      isPending={false}
      {...handlers}
    />,
  );
  return handlers;
};
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("Wizard", () => {
  it("moves forward, back, and finishes only on the last step", async () => {
    const { onFinish } = setup();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    click("Next");
    expect(await screen.findByText("Second")).toBeDefined();
    expect(document.activeElement?.textContent).toBe("Review");
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
    click("Back");
    expect(screen.getByText("First")).toBeDefined();
    click("Next");
    await screen.findByText("Second");
    click("Create project");
    await vi.waitFor(() => expect(onFinish).toHaveBeenCalledOnce());
  });

  it("stays on a step that is not valid", async () => {
    const validate = vi.fn(() => false);
    const { onFinish } = setup(validate);
    click("Next");
    await vi.waitFor(() => expect(validate).toHaveBeenCalled());
    expect(screen.getByText("First")).toBeDefined();
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("does not let people jump ahead", () => {
    setup();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /Review/ }).disabled).toBe(true);
  });
});
