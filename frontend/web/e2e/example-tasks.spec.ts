import { expect, test } from "@playwright/test";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { mockFailure, signIn } from "./fixtures/api";
import { makeTask, mockTasks } from "./fixtures/exampleTask";

const LIST = "/example-tasks";
const LIST_API = "/example-tasks?*";

test.describe("as a member", () => {
  test.beforeEach(({ page }) => signIn(page));

  test("creates the first task from the empty state", async ({ page }) => {
    await mockTasks(page, []);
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
    await expect(page.getByRole("cell", { name: "Plan launch", exact: true })).toBeVisible();
  });

  test("edits, completes and deletes from the row menu", async ({ page }) => {
    await mockTasks(page, [makeTask(1)]);
    await page.goto(LIST);
    await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);

    await page.getByRole("button", { name: "Actions for Task 1" }).click();
    await page.getByRole("menuitem", { name: "Mark as done" }).click();
    await expect(page.getByText("Done", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Actions for Task 1" }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("Task 1");
    await page.getByLabel("Title").fill("Renamed");
    await page.getByRole("button", { name: "Save changes" }).click();

    await page.getByRole("button", { name: "Actions for Renamed" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Delete “Renamed”?");
    await page.getByRole("button", { name: "Delete task" }).click();
    await expect(page.getByText("No tasks yet")).toBeVisible();
  });

  test("keeps search and page in the URL", async ({ page }) => {
    await mockTasks(page, Array.from({ length: 45 }, (_, index) => makeTask(index + 1)));
    await page.goto(LIST);
    await expect(page.getByText("1–20 of 45")).toBeVisible();
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText("21–40 of 45")).toBeVisible();

    await page.getByLabel("Search tasks").fill("Task 45");
    await expect(page).toHaveURL((url) => url.searchParams.get("q") === "Task 45" && !url.searchParams.has("page"));
    await page.reload();
    await expect(page.getByLabel("Search tasks")).toHaveValue("Task 45");
    await expect(page.getByRole("row")).toHaveCount(2);

    await page.getByLabel("Search tasks").fill("nothing");
    await expect(page.getByText("No matching tasks")).toBeVisible();
  });

  test("steps back when the last page empties", async ({ page }) => {
    await mockTasks(page, Array.from({ length: 21 }, (_, index) => makeTask(index + 1)));
    await page.goto(`${LIST}?page=2`);
    await page.getByRole("button", { name: "Actions for Task 21" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete task" }).click();
    await expect(page.getByRole("cell", { name: "Task 1", exact: true })).toBeVisible();
  });

  test("shows server validation under the field", async ({ page }) => {
    await mockFailure(page, "/example-tasks", 422, {
      code: "validation_failed",
      validationErrors: { title: ["This title is taken"] },
    });
    await page.goto(`${LIST}/new`);
    await page.getByLabel("Title").fill("Duplicate");
    await page.getByRole("button", { name: "Create task" }).click();
    await expect(page.getByText("This title is taken")).toBeVisible();
    await expect(page.getByLabel("Title")).toHaveValue("Duplicate");
  });

  test("recovers from a server error", async ({ page }) => {
    await mockFailure(page, LIST_API, 500, { code: "internal_error", message: "An unexpected error occurred." });
    await page.goto(LIST);
    await expect(page.getByRole("alert")).toContainText("An unexpected error occurred.");
    await mockTasks(page, [makeTask(7)]);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("cell", { name: "Task 7", exact: true })).toBeVisible();
  });

  test("shows a refusal without data", async ({ page }) => {
    await mockFailure(page, LIST_API, 403, { code: "forbidden", message: "You do not have permission." });
    await page.goto(LIST);
    await expect(page.getByRole("alert")).toContainText("You do not have permission.");
    await expect(page.getByRole("table")).toHaveCount(0);
  });

  test("renders markup in a title as text", async ({ page }) => {
    const title = "<img src=x onerror=\"document.title='xss'\">";
    await mockTasks(page, [makeTask(1, { title })]);
    await page.goto(LIST);
    await expect(page.getByRole("cell", { name: title, exact: true })).toBeVisible();
    await expect(page).not.toHaveTitle("xss");
  });
});

test("a viewer gets no way to change anything", async ({ page }) => {
  await signIn(page, UserRoleEnum.VIEWER);
  await mockTasks(page, [makeTask(1)]);
  await page.goto(LIST);
  await expect(page.getByRole("cell", { name: "Task 1", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "New task" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Actions for/ })).toHaveCount(0);
  await page.goto(`${LIST}/new`);
  await expect(page.getByText("Page not found")).toBeVisible();
});
