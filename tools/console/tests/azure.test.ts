import fs from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ISettings, ITask, IWorkItem } from "../shared/types.ts";
import { startFakeAzure, TOKEN } from "./helpers/fakeAzure.ts";
import { startConsole, waitUntil, type IConsole } from "./helpers/startConsole.ts";

let app: IConsole;
let azure: Awaited<ReturnType<typeof startFakeAzure>>;
beforeAll(async () => {
  app = await startConsole();
  azure = await startFakeAzure(app.home);
  await app.call("PATCH", "/settings", { checks: ["node -e 0"] });
});
afterAll(async () => {
  azure.close();
  await app.stop();
});

const connection = () => ({ organizationUrl: azure.url, project: "Shop", repository: "web" });
const connect = (input = {}) =>
  app.call<{ repository: string; message: string }>("POST", "/azure/connect", { ...connection(), ...input });
const settings = async () => (await app.call<ISettings>("GET", "/settings")).body.azure;

describe("connecting", () => {
  it("keeps a connection only when it works", async () => {
    expect((await connect({ token: "wrong" })).body.message).toContain("refused the access token");
    expect(await settings()).toEqual({ organizationUrl: "", project: "", repository: "", hasToken: false });

    expect((await connect({ organizationUrl: `${azure.url}//`, token: TOKEN })).body).toEqual({
      repository: "web",
    });
    expect(await settings()).toEqual({ ...connection(), hasToken: true });

    expect((await connect({ repository: "typo" })).body.message).toBe("No such thing");
    expect((await settings()).repository).toBe("web");
  });

  it("uses the saved token again, but never for another address", async () => {
    expect((await connect()).status).toBe(200);
    const elsewhere = await connect({ organizationUrl: azure.url.replace("127.0.0.1", "localhost") });
    expect(elsewhere.status).toBe(422);
    expect(elsewhere.body.message).toContain("Enter the personal access token again");
  });

  it("sends the token only over an encrypted connection, except to this computer", async () => {
    for (const organizationUrl of [
      "http://dev.azure.example/org",
      "ftp://127.0.0.1",
      "https://me:pw@example.com",
      "x",
    ]) {
      expect((await connect({ organizationUrl, token: TOKEN })).status).toBe(422);
    }
  });

  it("forgets the token on request", async () => {
    await app.call("DELETE", "/azure/connect");
    expect(await settings()).toEqual({ ...connection(), hasToken: false });
    expect(fs.readFileSync(path.join(app.root, ".pm/console/settings.json"), "utf8")).not.toContain(TOKEN);
    expect((await app.call("GET", "/azure/work-items")).body.message).toBe(
      "Connect Azure DevOps in Settings first.",
    );
  });
});

describe("working with Azure DevOps", () => {
  beforeEach(() => connect({ token: TOKEN }));

  it("cannot open a pull request before the main branch is there, or the task is done", async () => {
    azure.setEmpty(true);
    const { body: task } = await app.call<ITask>("POST", "/tasks", { title: "be slow", prompt: "" });
    expect((await app.call("POST", `/tasks/${task.id}/pull-request`)).body.message).toBe(
      "Only finished tasks can be sent.",
    );
    await app.call("POST", `/tasks/${task.id}/stop`);
    const { body: next } = await app.call<ITask>("POST", "/tasks", { title: "Quick", prompt: "" });
    await app.waitFor(next.id, "done");
    expect((await app.call("POST", `/tasks/${next.id}/pull-request`)).body.message).toContain("is empty");
    azure.setEmpty(false);
  });

  it("goes from a work item to a pull request", async () => {
    expect((await app.call("POST", "/azure/push", { branch: "main" })).status).toBe(200);
    const { body: items } = await app.call<IWorkItem[]>("GET", "/azure/work-items");
    expect(items).toEqual([{ id: 42, title: "Add export", type: "User Story", state: "New" }]);
    expect((await app.call("POST", "/azure/work-items/x/import")).status).toBe(422);

    const { body: imported } = await app.call<ITask>("POST", "/azure/work-items/42/import");
    expect(imported.prompt).toBe("Export the list & totals\n\nAcceptance criteria:\nCSV");
    const task = await app.waitFor(imported.id, "done");
    const { body } = await app.call<{ pullRequestUrl: string }>("POST", `/tasks/${task.id}/pull-request`);
    expect(body.pullRequestUrl).toBe(`${azure.url}/Shop/_git/web/pullrequest/7`);
    expect((await app.readTask(task.id)).task.pullRequestUrl).toBe(body.pullRequestUrl);
    expect(azure.bodies.at(-1)).toMatchObject({
      sourceRefName: `refs/heads/${task.branch}`,
      targetRefName: "refs/heads/main",
      workItemRefs: [{ id: "42" }],
    });
    expect(app.git("--git-dir", azure.repository, "rev-parse", task.branch)).toBe(
      app.git("rev-parse", task.branch),
    );
    expect(fs.readFileSync(path.join(app.root, ".git/config"), "utf8")).not.toMatch(
      /extraHeader|Authorization/i,
    );
  });

  it("pushes the branch that was asked for, and nothing else", async () => {
    app.git("branch", "asked-for");
    app.git("switch", "-qc", "checked-out-now");
    const push = (branch: string) => app.call("POST", "/azure/push", { branch });
    expect((await push("asked-for")).status).toBe(200);
    app.git("switch", "-q", "main");
    const pushed = app.git("--git-dir", azure.repository, "branch", "--format=%(refname:short)").split("\n");
    expect(pushed).toContain("asked-for");
    expect(pushed).not.toContain("checked-out-now");
    // Git would find these as well, or take them for something else.
    for (const name of ["HEAD", "heads/main", "main:other", "--all", "gone"]) {
      expect((await push(name)).body.message).toBe(`There is no branch ${name}.`);
    }
  });

  it("says why a push was refused, and does not call the work sent", async () => {
    const { body } = await app.call<ITask>("POST", "/tasks", { title: "Not welcome", prompt: "" });
    await app.waitFor(body.id, "done");
    azure.setRefusal("TF402455: Pushes to this branch are not permitted");
    const answer = await app.call("POST", `/tasks/${body.id}/pull-request`);
    azure.setRefusal();
    expect(answer.status).toBe(400);
    expect(answer.body.message).toMatch(/^git push failed: [^]*TF402455: Pushes to this branch/);
    expect((await app.readTask(body.id)).task.pullRequestUrl).toBeUndefined();
  });

  it("gives the token to no other server, whether redirected there or through a hook", async () => {
    const received: string[] = [];
    const other = createServer((request, response) => {
      received.push(`${request.url} ${request.headers.authorization ?? "no token"}`);
      response.writeHead(404).end();
    });
    await new Promise<void>((resolve) => other.listen(0, "127.0.0.1", resolve));
    const address = `http://127.0.0.1:${(other.address() as AddressInfo).port}`;

    azure.setRedirect(address);
    expect((await app.call("GET", "/azure/work-items")).status).toBe(400);
    expect((await app.call("POST", "/azure/push", { branch: "main" })).status).toBe(400);
    azure.setRedirect();
    expect(received).toEqual([]);

    app.setHook("pre-push", `git ls-remote ${address}/somebody/else.git || true`);
    app.git("commit", "-qm", "something to push", "--allow-empty");
    expect((await app.call("POST", "/azure/push", { branch: "main" })).status).toBe(200);
    app.removeHook("pre-push");
    other.close();
    expect(received).toEqual(["/somebody/else.git/info/refs?service=git-upload-pack no token"]);
  });

  it("brings the pull request up to date after a change, and opens a new one once that is merged", async () => {
    const { body } = await app.call<ITask>("POST", "/tasks", { title: "Round trip", prompt: "" });
    const { branch, worktree } = await app.waitFor(body.id, "done");
    const send = () =>
      app.call<{ pullRequestUrl: string; message: string }>("POST", `/tasks/${body.id}/pull-request`);
    const first = (await send()).body.pullRequestUrl;
    const change = async (text: string) => {
      const before = (await app.readTask(body.id)).task.runs.length;
      await app.call("POST", `/tasks/${body.id}/resume`, { text });
      await waitUntil("it is done again", async () => {
        const { task } = await app.readTask(body.id);
        return task.runs.length > before && task.status === "done";
      });
      return (await app.readTask(body.id)).task.hasUnsentWork;
    };

    // Claude found nothing to change, so there is nothing to send.
    expect(await change("Look again")).toBeFalsy();
    expect(await change("use the word blue")).toBe(true);
    fs.writeFileSync(path.join(worktree, "mine.txt"), "By hand");
    expect((await send()).body.message).toContain("Commit your own changes in");
    fs.rmSync(path.join(worktree, "mine.txt"));
    expect((await send()).body.pullRequestUrl).toBe(first);
    expect((await app.readTask(body.id)).task.hasUnsentWork).toBe(false);
    expect(app.git("--git-dir", azure.repository, "rev-parse", branch)).toBe(app.git("rev-parse", branch));

    azure.closePullRequests();
    expect((await send()).body.pullRequestUrl).not.toBe(first);
  });

  it("takes the steps of a bug, which has no description", async () => {
    const { body } = await app.call<ITask>("POST", "/azure/work-items/43/import");
    expect(body.prompt).toBe("Steps to reproduce:\nAdd two rows\nLook at the total");
    await app.waitFor(body.id, "done");
  });
});
