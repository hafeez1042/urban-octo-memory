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

test.describe("when the session has ended", () => {
  const loadMore = (page: Page) => page.getByRole("button", { name: "Load more" });
  const endedDialog = (page: Page) => page.getByRole("dialog", { name: "Your session has ended" });

  /** The first rows are there, and the next ones can only be loaded after another sign-in. */
  const endSession = async (page: Page) => {
    const microsoft = await mockMicrosoft(page, { expiresIn: 1 });
    await signIn(page);
    microsoft.tokens = "refused";
    await loadMore(page).click();
    await expect(endedDialog(page)).toBeVisible();
    microsoft.tokens = "given";
    microsoft.expiresIn = 3600;
    await page.evaluate(() => document.body.setAttribute("data-same-page", ""));
    return microsoft;
  };
  const isSamePage = (page: Page) => page.evaluate(() => document.body.hasAttribute("data-same-page"));

  test("asks to sign in in a small window, and the page goes on", async ({ page }) => {
    await endSession(page);
    const opened = page.waitForEvent("popup");
    await continueButton(page).click();
    const popup = await opened;
    await expect(endedDialog(page)).toHaveCount(0);
    await expect.poll(() => popup.isClosed()).toBe(true);
    await loadMore(page).click();
    await expect(people(page)).toHaveCount(6);
    expect(await isSamePage(page)).toBe(true);
  });

  test("opens the small window again when it was closed", async ({ page }) => {
    const microsoft = await endSession(page);
    microsoft.person = "waits";
    const opened = page.waitForEvent("popup");
    await continueButton(page).click();
    const popup = await opened;
    await expect(popup.getByRole("heading", { name: "Microsoft" })).toBeVisible();
    await popup.close();

    microsoft.person = "signs in";
    await continueButton(page).click();
    await expect(endedDialog(page)).toHaveCount(0);
    expect(await isSamePage(page)).toBe(true);
    // Counted at once, because a message goes away by itself.
    expect(await page.getByText("interaction_in_progress").count()).toBe(0);
  });

  test("says what Microsoft refused, and can be tried again", async ({ page }) => {
    const microsoft = await endSession(page);
    microsoft.person = "cancels";
    await continueButton(page).click();
    await expect(page.getByText("User declined to consent to access the app.")).toBeVisible();
    await expect(page.getByText("Trace ID")).toHaveCount(0);
    microsoft.person = "signs in";
    await continueButton(page).click();
    await expect(endedDialog(page)).toHaveCount(0);
  });

  test("leaves the page for it where small windows are blocked", async ({ page }) => {
    await endSession(page);
    await page.evaluate(() => {
      window.open = () => null;
    });
    await continueButton(page).click();
    await expect(people(page)).toHaveCount(3);
    await expect(page).toHaveURL(ADDRESS);
    expect(await isSamePage(page)).toBe(false);
  });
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
