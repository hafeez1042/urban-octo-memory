import { describe, expect, it } from "vitest";
import { createLine } from "../server/line.ts";
import { sleep } from "./helpers/startConsole.ts";

describe("a line", () => {
  it("lets one at a time through, in the order they came, also after a failure", async () => {
    const inLine = createLine();
    const events: string[] = [];
    const work = (name: string) => async () => {
      events.push(`${name} starts`);
      await sleep(20);
      events.push(`${name} ends`);
      if (name === "a") throw new Error("a failed");
      return name;
    };
    const results = await Promise.allSettled(["a", "b", "c"].map((name) => inLine(work(name))));
    expect(events).toEqual(["a starts", "a ends", "b starts", "b ends", "c starts", "c ends"]);
    expect(results.map(({ status }) => status)).toEqual(["rejected", "fulfilled", "fulfilled"]);
  });

  it("tells who has to wait, and lets them leave at once, without anyone overtaking", async () => {
    const inLine = createLine();
    const events: string[] = [];
    const waits = (name: string) => ({ onWait: () => events.push(`${name} waits`) });
    let finish = () => {};
    const slow = () => new Promise<void>((resolve) => (finish = resolve));
    const first = inLine(slow, waits("first")).then(() => events.push("first is done"));
    const controller = new AbortController();
    const second = inLine(slow, { ...waits("second"), signal: controller.signal });
    const third = inLine(() => Promise.resolve(events.push("third works")), waits("third"));

    controller.abort(new Error("Stopped"));
    await expect(second).rejects.toThrow("Stopped");
    await sleep(20);
    expect(events).toEqual(["second waits", "third waits"]);
    finish();
    await Promise.all([first, third]);
    expect(events.slice(2).sort()).toEqual(["first is done", "third works"]);
    await inLine(() => Promise.resolve(), waits("fourth"));
    expect(events).not.toContain("fourth waits");
  });
});
