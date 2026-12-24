import type { Page } from "@playwright/test";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { LONG_TEXT, makeId, mockFailure, signIn } from "./fixtures/api";
import { makeExampleTask, mockExampleTasks } from "./fixtures/exampleTask";
import { expect, test } from "./fixtures/test";

const LIST = "/example-tasks";
const LIST_API = `${LIST}?*`;
const ONE_API = `${LIST}/${makeId(1)}`;
const EDIT = `${ONE_API}/edit`;
const BROKEN = { code: "internal_error", message: "An unexpected error occurred." };
const REFUSED = { code: "forbidden", message: "You do not have permission." };

const makeExampleTasks = (count: number, change = {}) =>
  Array.from({ length: count }, (_, index) => makeExampleTask(index + 1, change));
const cell = (page: Page, name: string) => page.getByRole("cell", { name, exact: true });
const menu = (page: Page, title: string) =>
  page.getByRole("button", { name: `Actions for ${title}`, exact: true });
const choose = async (page: Page, title: string, action: string) => {
  await menu(page, title).click();
  await page.getByRole("menuitem", { name: action }).click();
};

test.describe("the list", () => {
  test.beforeEach(({ page }) => signIn(page));

  test("leads from its empty state to the first task", async ({ page }) => {
    await mockExampleTasks(page, []);
    await page.goto(LIST);
    await expect(page.getByText("No tasks yet")).toBeVisible();
    await expect(page.getByRole("link", { name: "New task" })).toHaveCount(1);

    await page.getByRole("link", { name: "New task" }).click();
    await page.getByRole("button", { name: "Create task" }).click();
    await expect(page.getByLabel("Title")).toBeFocused();
    await expect(page.getByText("Enter a title")).toBeVisible();

    await page.getByLabel("Title").fill("Plan launch");
    await page.getByRole("button", { name: "Create task" }).click();
    await expect(page.getByText("Task created")).toBeVisible();
    await expect(cell(page, "Plan launch")).toBeVisible();
  });

  test("changes and deletes from the row menu", async ({ page }) => {
    await mockExampleTasks(page);
    await page.goto(LIST);
    await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
    await choose(page, "Task 1", "Mark as done");
    await expect(page.getByText("Done", { exact: true })).toBeVisible();
    await choose(page, "Task 1", "Reopen");
    await expect(page.getByText("Open", { exact: true })).toBeVisible();

    await choose(page, "Task 1", "Delete");
    await expect(page.getByRole("alertdialog")).toContainText("Delete “Task 1”?");
    await page.getByRole("button", { name: "Delete task" }).click();
    await expect(page.getByText("No tasks yet")).toBeVisible();
  });

  test("keeps search and page in the URL", async ({ page }) => {
    await mockExampleTasks(page, makeExampleTasks(45));
    await page.goto(LIST);
    await expect(page.getByText("1–20 of 45")).toBeVisible();
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText("21–40 of 45")).toBeVisible();

    await page.getByLabel("Search tasks").fill("Task 45");
    await expect(page).toHaveURL(
      (url) => url.searchParams.get("q") === "Task 45" && !url.searchParams.has("page"),
    );
    await page.reload();
    await expect(page.getByLabel("Search tasks")).toHaveValue("Task 45");
    await expect(page.getByRole("row")).toHaveCount(2);

    await page.getByLabel("Search tasks").fill("nothing");
    await expect(page.getByText("No matching tasks")).toBeVisible();
  });

  test("goes back from a search to the page it was started on", async ({ page }) => {
    // Only somebody with more than one page has links on top.
    await signIn(page, UserRoleEnum.ADMIN);
    await mockExampleTasks(page, makeExampleTasks(45));
    await page.goto(`${LIST}?page=3`);
    await page.getByRole("link", { name: "Tasks" }).click();
    // Only the address remembers the page now.
    await page.reload();
    await page.getByLabel("Search tasks").fill("Task 45");
    await expect(page.getByRole("row")).toHaveCount(2);
    await page.goBack();
    await expect(page.getByText("41–45 of 45")).toBeVisible();
    await expect(page).toHaveURL(`${LIST}?page=3`);
  });

  test("steps back when the last page empties", async ({ page }) => {
    await mockExampleTasks(page, makeExampleTasks(21));
    await page.goto(`${LIST}?page=2`);
    await choose(page, "Task 21", "Delete");
    await page.getByRole("button", { name: "Delete task" }).click();
    await expect(cell(page, "Task 1")).toBeVisible();
  });

  test("recovers from a server error", async ({ page }) => {
    await mockFailure(page, LIST_API, 500, BROKEN);
    await page.goto(LIST);
    await expect(page.getByRole("alert")).toContainText(BROKEN.message);
    await mockExampleTasks(page, [makeExampleTask(7)]);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(cell(page, "Task 7")).toBeVisible();
  });

  test("shows a refusal without data", async ({ page }) => {
    await mockFailure(page, LIST_API, 403, REFUSED);
    await page.goto(LIST);
    await expect(page.getByRole("alert")).toContainText(REFUSED.message);
    await expect(page.getByRole("table")).toHaveCount(0);
  });

  test("reports a refused change, and leaves the row and the dialog as they were", async ({ page }) => {
    await mockExampleTasks(page);
    await mockFailure(page, ONE_API, 403, REFUSED);
    await page.goto(LIST);
    await choose(page, "Task 1", "Mark as done");
    await expect(page.getByText(REFUSED.message)).toHaveCount(1);
    await expect(page.getByText("Open", { exact: true })).toBeVisible();

    await choose(page, "Task 1", "Delete");
    await page.getByRole("button", { name: "Delete task" }).click();
    await expect(page.getByText(REFUSED.message)).toHaveCount(2);
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(cell(page, "Task 1")).toBeVisible();
  });

  test("can be used with the keyboard alone", async ({ page }) => {
    await mockExampleTasks(page);
    await page.goto(LIST);
    await menu(page, "Task 1").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: "Edit" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("menuitem", { name: "Delete" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu(page, "Task 1")).toBeFocused();
  });

  test("fits a very long title", { tag: "@phone" }, async ({ page }) => {
    await mockExampleTasks(page, [makeExampleTask(1, { title: LONG_TEXT })]);
    await page.goto(LIST);
    await expect(menu(page, LONG_TEXT)).toBeInViewport({ ratio: 1 });
    await choose(page, LONG_TEXT, "Delete");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Delete task" })).toBeInViewport({ ratio: 1 });
  });

  test("renders markup in a title as text", async ({ page }) => {
    const title = "<img src=x onerror=\"document.title='xss'\">";
    await mockExampleTasks(page, [makeExampleTask(1, { title })]);
    await page.goto(LIST);
    await expect(cell(page, title)).toBeVisible();
    await expect(page).not.toHaveTitle("xss");
  });
});

test.describe("the form", () => {
  test.beforeEach(({ page }) => signIn(page));

  test("sends only what was changed, so nothing of a colleague is undone", async ({ page }) => {
    await mockExampleTasks(page, [makeExampleTask(1, { description: "Details", completed: true })]);
    await page.goto(EDIT);
    await page.getByLabel("Title").fill("Renamed");
    const sent = page.waitForRequest((request) => request.method() === "PATCH");
    await page.getByRole("button", { name: "Save changes" }).click();
    expect((await sent).postDataJSON()).toEqual({ title: "Renamed" });
    await expect(page.getByText("Done", { exact: true })).toBeVisible();
    await choose(page, "Renamed", "Edit");
    await expect(page.getByLabel("Description")).toHaveValue("Details");
  });

  test("shows server validation under the field", async ({ page }) => {
    await mockFailure(page, LIST, 422, {
      code: "validation_failed",
      validationErrors: { title: ["This title is taken"] },
    });
    await page.goto(`${LIST}/new`);
    await page.getByLabel("Title").fill("Duplicate");
    await page.getByRole("button", { name: "Create task" }).click();
    await expect(page.getByText("This title is taken")).toBeVisible();
    await expect(page.getByLabel("Title")).toHaveValue("Duplicate");
  });

  test("offers a retry instead of empty fields when the task does not load", async ({ page }) => {
    await mockFailure(page, ONE_API, 500, BROKEN);
    await page.goto(EDIT);
    await expect(page.getByRole("alert")).toContainText(BROKEN.message);
    await expect(page.getByLabel("Title")).toHaveCount(0);
    await mockExampleTasks(page);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("Task 1");
  });

  test("starts empty for a new task, also right after another was edited", async ({ page }) => {
    await mockExampleTasks(page);
    await page.goto(`${LIST}/new`);
    await page.getByRole("link", { name: "Cancel" }).click();
    await choose(page, "Task 1", "Edit");
    await expect(page.getByLabel("Title")).toHaveValue("Task 1");
    await page.evaluate(() => history.go(-2));
    await expect(page.getByLabel("Title")).toHaveValue("");
  });

  test("leads back to the same search and page", async ({ page }) => {
    const view = `${LIST}?q=tea&page=2`;
    await mockExampleTasks(page, makeExampleTasks(45, { description: "tea" }));
    await page.goto(view);
    await page.getByRole("link", { name: "New task" }).click();
    await page.getByRole("link", { name: "Cancel" }).click();
    await expect(page).toHaveURL(view);

    await choose(page, "Task 21", "Edit");
    await page.getByLabel("Title").fill("Task renamed");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(view);
    await expect(cell(page, "Task renamed")).toBeVisible();
  });
});

test("a viewer gets no way to change anything", async ({ page }) => {
  await signIn(page, UserRoleEnum.VIEWER);
  await mockExampleTasks(page);
  await page.goto(LIST);
  await expect(cell(page, "Task 1")).toBeVisible();
  await expect(page.getByRole("link", { name: "New task" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Actions for/ })).toHaveCount(0);
  for (const address of [`${LIST}/new`, EDIT]) {
    await page.goto(address);
    await expect(page.getByText("Page not found")).toBeVisible();
  }
});
