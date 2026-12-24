import { afterEach, describe, expect, it } from "vitest";
import { eventBus } from "@repo/backend/lib/events/eventBus";
import { registerSubscribers } from "../../src/subscribers";
import { signInAs } from "../helpers/client";

const alice = signInAs("alice");

describe("transactions and events", () => {
  afterEach(registerSubscribers);

  it("publishes after commit", async () => {
    const names: string[] = [];
    eventBus.subscribe("example_task.created", (event) => void names.push(event.name));
    await alice.post("/example-tasks").send({ title: "Event" });
    expect(names).toEqual(["example_task.created"]);
  });

  it("rolls the write back and stays silent when a step in the transaction fails", async () => {
    await alice.get("/me");
    const names: string[] = [];
    eventBus.subscribe("*", (event) => void names.push(event.name));
    eventBus.subscribeBeforeCommit(() => {
      throw new Error("boom");
    });

    const response = await alice.post("/example-tasks").send({ title: "Never saved" });
    expect(response.status).toBe(500);
    expect(names).toEqual([]);
    expect((await alice.get("/example-tasks")).body.meta.total).toBe(0);
  });

  it("does not fail the request when an after-commit handler throws", async () => {
    eventBus.subscribe("*", () => {
      throw new Error("mail server down");
    });
    expect((await alice.post("/example-tasks").send({ title: "Saved" })).status).toBe(201);
  });
});
