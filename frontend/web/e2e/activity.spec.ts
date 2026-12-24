import { expect, test } from "@playwright/test";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { mockActivity, mockFailure, signIn } from "./fixtures/api";

test("an administrator loads the log page by page", async ({ page }) => {
  await signIn(page, UserRoleEnum.ADMIN);
  await mockActivity(page, 5, 3);
  await page.goto("/activity");
  await expect(page.getByRole("cell", { name: /Person/ })).toHaveCount(3);
  await page.getByRole("button", { name: "Load more" }).click();
  await expect(page.getByRole("cell", { name: /Person/ })).toHaveCount(5);
  await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(0);
});

test("an empty log says so, and an error offers a retry", async ({ page }) => {
  await signIn(page, UserRoleEnum.ADMIN);
  await mockActivity(page, 0, 3);
  await page.goto("/activity");
  await expect(page.getByText("No activity yet")).toBeVisible();

  await mockFailure(page, "/audit-logs*", 500, { message: "Broken" });
  await page.reload();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("a member cannot open it", async ({ page }) => {
  await signIn(page);
  await page.goto("/activity");
  await expect(page.getByText("Page not found")).toBeVisible();
});
