import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import type { ITask } from "../shared/types.ts";
import { sleep, startConsole, waitUntil, type IConsole } from "./helpers/startConsole.ts";

const SECOND_MS = 1000;
/** The console looks every thirty seconds whether something can go on. */
const LOOK_MS = 30 * SECOND_MS;

const withConsole = (work: (app: IConsole) => Promise<void>) => async () => {
  const app = await startConsole();
  await work(app).finally(app.stop);
};
const create = async (app: IConsole, title: string) =>
  (await app.call<ITask>("POST", "/tasks", { title, prompt: "" })).body;

it.concurrent(
  "a task goes on by itself once the usage limit is over",
  withConsole(async (app) => {
    app.setLimit("Claude AI usage limit reached|9999999999");
    const { id } = await create(app, "Patient");
    await waitUntil("it waits", async () => (await app.readTask(id)).task.waitUntil);
    await app.close();

    // As if the limit ends a few seconds after the console was opened.
    app.setLimit();
    const file = path.join(app.root, ".pm/console/tasks.json");
    const [task] = JSON.parse(fs.readFileSync(file, "utf8")) as ITask[];
    const until = new Date(Date.now() + 5 * SECOND_MS).toISOString();
    fs.writeFileSync(file, JSON.stringify([{ ...task, waitUntil: until }]));
    await app.open();
    expect((await app.readTask(id)).task).toMatchObject({ status: "queued", waitUntil: until });

    await sleep(LOOK_MS - SECOND_MS);
    const { runs } = await app.waitFor(id, "done");
    expect(Date.parse(runs[0]?.startedAt ?? "")).toBeGreaterThan(Date.parse(until));
  }),
  90_000,
);

it.concurrent(
  "the console keeps running while its settings cannot be read",
  withConsole(async (app) => {
    const { id } = await create(app, "be slow");
    await waitUntil("Claude works", () => app.claudeCalls().length > 0);
    fs.writeFileSync(path.join(app.root, ".pm/console/settings.json"), "{ half");
    await sleep(LOOK_MS + 2 * SECOND_MS);
    expect((await app.readTask(id)).task.status).toBe("running");
    const { status, body } = await app.call("GET", "/settings");
    expect(status).toBe(500);
    expect(body.message).toContain("settings.json is not readable JSON. Correct or delete it.");
  }),
  90_000,
);
