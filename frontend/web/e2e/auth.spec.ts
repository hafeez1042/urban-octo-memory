import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { mockActivity, mockActor, mockFailure, signIn } from "./fixtures/api";
import { expect, test } from "./fixtures/test";

test("signs in, returns to the address that was opened, and signs out", async ({ page }) => {
  await mockActor(page, UserRoleEnum.ADMIN);
  await mockActivity(page, 3, 3);
  await page.goto("/activity");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByRole("button", { name: "Continue as admin" }).click();
  await expect(page.getByRole("cell", { name: "Person 1" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("an expired session returns to sign-in", async ({ page }) => {
  await signIn(page);
  await mockFailure(page, "/me", 401, { code: "not_authorized" });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("a disabled person is told so, and can sign out", async ({ page }) => {
  await signIn(page);
  await mockFailure(page, "/me", 403, { code: "forbidden", message: "You do not have permission." });
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("You do not have permission.");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});
