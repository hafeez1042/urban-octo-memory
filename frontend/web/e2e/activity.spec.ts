import type { Page } from "@playwright/test";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { mockActivity, mockFailure, signIn } from "./fixtures/api";
import { expect, test } from "./fixtures/test";

const LOG_API = "/audit-logs*";
const BROKEN = { code: "internal_error", message: "An unexpected error occurred." };

const entries = (page: Page) => page.getByRole("cell", { name: /Person/ });

test.describe("an administrator", () => {
  test.beforeEach(({ page }) => signIn(page, UserRoleEnum.ADMIN));

  test("loads the log page by page", async ({ page }) => {
    await mockActivity(page, 5, 3);
    await page.goto("/activity");
    await expect(entries(page)).toHaveCount(3);
    await page.getByRole("button", { name: "Load more" }).click();
    await expect(entries(page)).toHaveCount(5);
    await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(0);
  });

  test("keeps the rows when the next page fails, and can ask for it again", async ({ page }) => {
    await mockActivity(page, 5, 3);
    await page.goto("/activity");
    await expect(entries(page)).toHaveCount(3);
    await mockFailure(page, LOG_API, 500, BROKEN);
    await page.getByRole("button", { name: "Load more" }).click();
    await expect(page.getByText(BROKEN.message)).toBeVisible();
    await expect(entries(page)).toHaveCount(3);

    await mockActivity(page, 5, 3);
    await page.getByRole("button", { name: "Load more" }).click();
    await expect(entries(page)).toHaveCount(5);
  });

  test("sees that the log is empty", async ({ page }) => {
    await mockActivity(page, 0, 3);
    await page.goto("/activity");
    await expect(page.getByText("No activity yet")).toBeVisible();
  });

  test("can try again after an error", async ({ page }) => {
    await mockFailure(page, LOG_API, 500, BROKEN);
    await page.goto("/activity");
    await expect(page.getByRole("alert")).toContainText(BROKEN.message);
    await mockActivity(page, 1, 3);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(entries(page)).toHaveCount(1);
  });
});

test("a member neither finds it nor can open it", async ({ page }) => {
  await signIn(page);
  await page.goto("/activity");
  await expect(page.getByText("Page not found")).toBeVisible();
  await expect(page.getByRole("link", { name: "Activity" })).toHaveCount(0);
});
