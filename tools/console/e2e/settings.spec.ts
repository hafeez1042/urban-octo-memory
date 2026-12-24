import type { Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { startFakeAzure, TOKEN } from "../tests/helpers/fakeAzure.ts";
import { expect, test } from "./fixtures.ts";

const connect = async (page: Page, url: string, token: string) => {
  await page.getByLabel("Organization URL").fill(url);
  await page.getByLabel("Project").fill("Shop");
  await page.getByLabel("Repository").fill("web");
  await page.getByLabel("Personal access token").fill(token);
  await page.getByRole("button", { name: "Connect" }).click();
};

test("Azure DevOps: from connecting to a pull request", async ({ page, app }) => {
  const azure = await startFakeAzure(app.home);
  await page.goto("/settings");
  await connect(page, azure.url, "wrong");
  await expect(page.getByText(/refused the access token/)).toBeVisible();
  await expect(page.getByLabel("Project")).toHaveValue("Shop");
  await connect(page, azure.url, TOKEN);
  await expect(page.getByText("Connected to web")).toBeVisible();
  await expect(page.getByText("Shop / web")).toBeVisible();
  // Somebody goes to another branch in the terminal. The button does what it says.
  app.git("switch", "-qc", "other");
  await page.getByRole("button", { name: "Push main" }).click();
  await expect(page.getByText("Pushed main")).toBeVisible();
  app.git("switch", "-q", "main");
  expect(app.git("--git-dir", azure.repository, "branch", "--format=%(refname:short)")).toBe("main");

  await page.goto("/tasks/new");
  await page.getByRole("button", { name: "Start Add export" }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.getByRole("link", { name: "Add export" }).click();
  await page.getByRole("button", { name: "Create pull request" }).click();
  await expect(page.getByRole("link", { name: "View pull request" })).toHaveAttribute(
    "href",
    `${azure.url}/Shop/_git/web/pullrequest/7`,
  );

  await page.getByLabel("Ask for a change").fill("use the word blue");
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByRole("button", { name: "Update pull request" }).click();
  await expect(page.getByRole("link", { name: "View pull request" })).toBeVisible();
  expect(azure.bodies.filter((body) => "sourceRefName" in body)).toHaveLength(1);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Actions for Azure DevOps" }).click();
  await page.getByRole("menuitem", { name: "Change" }).click();
  await expect(page.getByLabel("Personal access token")).toHaveValue("");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Actions for Azure DevOps" }).click();
  await page.getByRole("menuitem", { name: "Disconnect" }).click();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByLabel("Organization URL")).toHaveValue(azure.url);
  await page.goto("/tasks/new");
  await expect(page.getByLabel("Title")).toBeVisible();
  await expect(page.getByText("Open work items")).toHaveCount(0);
  azure.close();
});

test("nothing waits for a slow Azure DevOps", async ({ page, app }) => {
  const azure = await startFakeAzure(app.home);
  await app.call("POST", "/azure/connect", {
    organizationUrl: azure.url,
    project: "Shop",
    repository: "web",
    token: TOKEN,
  });
  azure.setDelay(8000);
  await page.goto("/tasks/new");
  await expect(page.getByText("Open work items")).toBeVisible();
  await page.getByLabel("Title").fill("Quick");
  await page.getByRole("button", { name: "Start task" }).click();
  await expect(page).toHaveURL(/\/tasks$/, { timeout: 3000 });
  azure.close();
});

test("MCP servers are added and removed", async ({ page }) => {
  await page.goto("/settings");
  const add = async (name: string, target: string) => {
    await page.getByRole("button", { name: "Add server" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Name")).toBeFocused();
    await dialog.getByLabel("Name").fill(name);
    await dialog.getByLabel("URL or command").fill(target);
    await dialog.getByRole("button", { name: "Add server" }).click();
  };
  await add("docs", "https://mcp.example.com");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("listitem").filter({ hasText: "docs" })).toContainText(
    "https://mcp.example.com",
  );

  await add("docs", "npx other");
  await expect(page.getByText("“docs” already exists.")).toBeVisible();
  await expect(page.getByRole("dialog").getByLabel("URL or command")).toHaveValue("npx other");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Actions for docs" }).click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Remove “docs”?");
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("https://mcp.example.com")).toHaveCount(0);
});

test("the test commands follow the project, except while others are chosen", async ({ page, app }) => {
  const writeScripts = (...names: string[]) => {
    const scripts = Object.fromEntries(names.map((name) => [name, "x"]));
    fs.writeFileSync(path.join(app.root, "package.json"), JSON.stringify({ scripts }));
  };
  const commands = page.getByLabel("Test commands");
  const save = async () => {
    const isSaved = page.waitForResponse((response) => response.request().method() === "PATCH");
    await page.getByRole("button", { name: "Save" }).click();
    await isSaved;
  };
  await app.call("PATCH", "/settings", { checks: [] });
  writeScripts("test");
  await page.goto("/settings");
  await expect(commands).toHaveValue("npm run test");
  await page.getByLabel("Tasks at the same time").fill("3");
  await save();
  writeScripts("lint", "test");
  await page.reload();
  await expect(commands).toHaveValue("npm run lint\nnpm run test");

  await commands.fill("make test");
  await save();
  await page.reload();
  await expect(commands).toHaveValue("make test");
  await commands.fill("");
  await save();
  await expect(commands).toHaveValue("npm run lint\nnpm run test");
});

test("the pipeline's settings are kept", async ({ page }) => {
  await page.goto("/settings");
  await page.getByLabel("Tasks at the same time").fill("4");
  await page.getByLabel("Test commands").fill("pnpm test\n\n  pnpm lint  ");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Tasks at the same time")).toHaveValue("4");
  await expect(page.getByLabel("Test commands")).toHaveValue("pnpm test\npnpm lint");
});
