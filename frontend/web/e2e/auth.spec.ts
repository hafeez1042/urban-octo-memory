import { expect, test } from "@playwright/test";
import { mockFailure, signIn } from "./fixtures/api";
import { mockTasks } from "./fixtures/exampleTask";

test("signs in and out", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await signIn(page);
  await mockTasks(page);
  await page.getByRole("button", { name: "Continue as member" }).click();
  await expect(page.getByRole("cell", { name: "Task 1", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("an expired session returns to sign-in", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("dev-token", "expired"));
  await mockFailure(page, "/me", 401, { code: "not_authorized" });
  await page.goto("/example-tasks");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});
