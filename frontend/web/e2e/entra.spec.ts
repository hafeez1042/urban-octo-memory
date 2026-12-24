import type { Page } from "@playwright/test";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { mockActivity, mockActor } from "./fixtures/api";
import { mockMicrosoft } from "./fixtures/entra";
import { expect, test } from "./fixtures/test";

const ADDRESS = "/activity?from=mail";

test.beforeEach(async ({ page }) => {
  await mockActor(page, UserRoleEnum.ADMIN);
  await mockActivity(page, 6, 3);
  await page.goto(ADDRESS);
});

const continueButton = (page: Page) => page.getByRole("button", { name: "Continue with Microsoft" });
const people = (page: Page) => page.getByRole("cell", { name: /Person/ });
const signIn = async (page: Page) => {
  await continueButton(page).click();
  await expect(people(page)).toHaveCount(3);
};

test("signs in and returns to the address that was opened", async ({ page, baseURL }) => {
  const microsoft = await mockMicrosoft(page);
  await signIn(page);
  await expect(page).toHaveURL(ADDRESS);
  const [{ searchParams }] = microsoft.visits as [URL];
  expect(searchParams.get("redirect_uri")).toBe(baseURL);
  expect(searchParams.get("code_challenge_method")).toBe("S256");

  await page.reload();
  await expect(people(page)).toHaveCount(3);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("signs out at Microsoft and comes back to the sign-in page", async ({ page, baseURL }) => {
  const microsoft = await mockMicrosoft(page);
  await signIn(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(continueButton(page)).toBeVisible();
  expect(microsoft.visits.at(-1)?.pathname).toMatch(/\/logout$/);
  expect(microsoft.visits.at(-1)?.searchParams.get("post_logout_redirect_uri")).toBe(baseURL);
  await page.goto(ADDRESS);
  await expect(continueButton(page)).toBeVisible();
});

test("says what Microsoft refused, and signs in the next time", async ({ page }) => {
  const microsoft = await mockMicrosoft(page, { person: "cancels" });
  await continueButton(page).click();
  await expect(page.getByText("User declined to consent to access the app.")).toBeVisible();
  await expect(page.getByText("Trace ID")).toHaveCount(0);
  microsoft.person = "signs in";
  await signIn(page);
});

test("signs in after going back from Microsoft’s page", async ({ page }) => {
  const microsoft = await mockMicrosoft(page, { person: "waits" });
  await continueButton(page).click();
  await expect(page.getByRole("heading", { name: "Microsoft" })).toBeVisible();
  await page.goBack();
  microsoft.person = "signs in";
  await signIn(page);
});

test("asks to sign in again when the session has ended, at once", async ({ page }) => {
  const microsoft = await mockMicrosoft(page, { expiresIn: 1 });
  await signIn(page);
  microsoft.tokens = "refused";
  await page.getByRole("button", { name: "Load more" }).click();
  await expect(continueButton(page)).toBeVisible();
  microsoft.tokens = "given";
  await signIn(page);
});

test("keeps the page when the connection drops while the session is renewed", async ({ page }) => {
  const microsoft = await mockMicrosoft(page, { expiresIn: 1 });
  await signIn(page);
  microsoft.tokens = "unreachable";
  const loadMore = page.getByRole("button", { name: "Load more" });
  await loadMore.click();
  await expect(page.getByText("Can’t reach the server.")).toBeVisible({ timeout: 10_000 });
  await expect(people(page)).toHaveCount(3);
  microsoft.tokens = "given";
  await loadMore.click();
  await expect(people(page)).toHaveCount(6);
});
