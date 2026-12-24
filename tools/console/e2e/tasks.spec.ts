import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

const create = async (page: Page, title: string, prompt = "") => {
  await page.goto("/tasks/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("What should be done?").fill(prompt);
  await page.getByRole("button", { name: "Start task" }).click();
  await expect(page).toHaveURL(/\/tasks$/);
};
const group = (page: Page, name: string) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: new RegExp(`^${name}`) }) });
const run = (page: Page, name: string) => page.getByRole("button", { name });

test("a task is built, reviewed, fixed and tested while the page is open", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("No tasks yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "New task" })).toHaveCount(1);
  await page.getByRole("link", { name: "New task" }).click();
  await page.getByLabel("Title").fill("start bad");
  await page.getByRole("button", { name: "Start task" }).click();

  // Nothing is reloaded by hand from here on.
  await expect(group(page, "In progress").getByRole("link", { name: "start bad" })).toBeVisible();
  await expect(group(page, "In progress").getByRole("list", { name: "Pipeline" })).toContainText(
    /Build.*Review.*Test/,
  );
  await expect(group(page, "Done").getByRole("link", { name: "start bad" })).toBeVisible();

  await page.getByRole("link", { name: "start bad" }).click();
  await expect(page).toHaveTitle("start bad");
  await expect(page.getByRole("list", { name: "Pipeline" }).getByRole("heading")).toHaveText([
    /Build/,
    /Review/,
    /Fix/,
    /Review/,
    /Test/,
  ]);
  await expect(run(page, "passed Fix")).toHaveAttribute("aria-expanded", "true");
  await run(page, "failed Review").click();
  await expect(run(page, "passed Fix")).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("work.txt:1 is bad")).toBeVisible();
  await expect(page.getByText("VERDICT")).toHaveCount(0);
});

test("a question is answered in place", async ({ page }) => {
  await create(page, "Paint the wall", "ask me first");
  await expect(group(page, "Needs you")).toContainText("Which colour?");
  await page.getByRole("link", { name: "Paint the wall" }).click();
  await expect(page.getByRole("alert")).toHaveText("Which colour?");

  await page.getByRole("button", { name: "Send answer" }).click();
  await expect(page.getByLabel("Your answer")).toBeFocused();
  await page.getByLabel("Your answer").fill("use blue");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Ask for a change")).toBeVisible();
  await expect(page.getByLabel("Ask for a change")).toHaveValue("");

  await page.getByLabel("Ask for a change").fill("Also the door");
  await page.getByRole("button", { name: "Send" }).click();
  await run(page, "passed Fix").waitFor();
  await expect(page.getByText("Also the door")).toBeVisible();
});

test("a task is stopped, continued and deleted", async ({ page }) => {
  await create(page, "be slow");
  await page.getByRole("link", { name: "be slow" }).click();
  await expect(page.getByText("In progress")).toBeVisible();
  await expect(page.getByRole("button", { name: "Actions for be slow" })).toHaveCount(0);
  await run(page, "running Build").waitFor();
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.getByText("Stopped", { exact: true })).toBeVisible();
  await expect(run(page, "stopped Build")).toBeVisible();

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Stop", exact: true }).click();

  const failures: string[] = [];
  page.on("response", (response) => {
    if (!response.ok()) failures.push(response.url());
  });
  await page.getByRole("button", { name: "Actions for be slow" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Delete “be slow”?");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Actions for be slow" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(page.getByText("No tasks yet")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(page.getByText("No tasks yet")).toBeVisible();
  expect(failures).toEqual([]);
});

test("everything works without a network, because the console is on this computer", async ({ page }) => {
  await page.goto("/tasks/new");
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await page.getByLabel("Title").fill("On a train");
  await page.getByRole("button", { name: "Start task" }).click();
  await expect(group(page, "Done").getByRole("link", { name: "On a train" })).toBeVisible();
});

test("failing tests show their output, and can be tried again", async ({ page, app }) => {
  const fails = `node -e "console.log('tests are red');process.exit(1)"`;
  await app.call("PATCH", "/settings", { checks: [fails] });
  await create(page, "Never green");
  await expect(group(page, "Needs you")).toContainText("The tests still fail after 3 fixes.", {
    timeout: 20_000,
  });
  await page.getByRole("link", { name: "Never green" }).click();
  await expect(page.getByText("tests are red", { exact: true })).toBeVisible();
  await app.call("PATCH", "/settings", { checks: ["node -e 0"] });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Done", { exact: true })).toBeVisible();
});

test("a usage limit makes a task wait, and says until when", async ({ page, app }) => {
  app.setLimit(`Claude AI usage limit reached|${Math.floor(Date.now() / 1000) + 3600}`);
  await create(page, "Patient");
  await expect(group(page, "In progress")).toContainText(/Usage limit until \d/);
});

test("losing the console is shown, and nothing typed is lost", async ({ page, app }) => {
  await create(page, "Paint", "ask me first");
  await page.getByRole("link", { name: "Paint" }).click();
  await page.getByLabel("Your answer").fill("use blue");
  await app.close();
  await expect(page.getByText("The console is not running. Start it again in the terminal.")).toBeVisible();
  await page.getByRole("button", { name: "Send answer" }).click();
  await expect(page.getByLabel("Your answer")).toHaveValue("use blue");

  await app.open();
  await expect(page.getByText("The console is not running.")).toHaveCount(0);
  await page.getByRole("button", { name: "Send answer" }).click();
  await expect(page.getByText("Done", { exact: true })).toBeVisible();
});

test("tabs in the background leave the connection to the one in front", async ({ page, context, app }) => {
  /** Playwright shows every tab as if it were in front. */
  const setHidden = (tab: Page, isHidden: boolean) =>
    tab.evaluate((value) => {
      Object.defineProperty(document, "hidden", { value, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, isHidden);

  // A browser keeps no more than six connections to the same address.
  for (let count = 0; count < 6; count += 1) {
    const tab = count === 0 ? page : await context.newPage();
    await tab.goto("/tasks");
    await expect(tab.getByText("No tasks yet")).toBeVisible();
    await setHidden(tab, true);
  }
  const front = await context.newPage();
  await create(front, "Made in front");
  await expect(group(front, "Done").getByRole("link", { name: "Made in front" })).toBeVisible();

  await app.call("PATCH", "/settings", { parallel: 1 });
  await setHidden(page, false);
  await expect(group(page, "Done").getByRole("link", { name: "Made in front" })).toBeVisible({
    timeout: 2000,
  });
});
