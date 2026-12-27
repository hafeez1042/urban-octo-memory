import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { LONG_TEXT, makeId, mockActivity, mockFailure, signIn } from "./fixtures/api";
import { makeExampleTask, mockExampleTasks } from "./fixtures/exampleTask";
import { expect, test } from "./fixtures/test";
// scaffold:imports

/** Add every new page here: it is checked on a desktop and a phone, in light and dark. */
const PAGES = [
  { path: "/example-tasks", ready: "Search tasks" },
  { path: "/example-tasks/new", ready: "Title" },
  { path: `/example-tasks/${makeId(1)}/edit`, ready: "Title" },
  { path: "/activity", ready: "Activity" },
  { path: "/nowhere", ready: "Page not found" },
  // scaffold:pages
];

const mockData = async (page: Page) => {
  await mockExampleTasks(page, [
    makeExampleTask(1, { title: LONG_TEXT }),
    makeExampleTask(2, { completed: true }),
  ]);
  await mockActivity(page, 3, 3);
  // scaffold:mocks
};

/** Accessible, nothing to scroll sideways, everything you can press is on the screen, one main action. */
const expectGoodLayout = async (page: Page) => {
  await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const outside = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    // The links of the navigation may scroll, except the one of this page.
    const controls = "a:not(nav a:not([aria-current])), button, input, select, textarea";
    // A dialog, form or section may have its own main action; otherwise the page has one.
    const mainActions = new Map<Element, string[]>();
    for (const button of document.querySelectorAll("[data-slot='button'][data-variant='default']")) {
      const owner = button.closest("[role='dialog'], [role='alertdialog'], form, section") ?? document.body;
      mainActions.set(owner, [...(mainActions.get(owner) ?? []), button.textContent ?? ""]);
    }
    return {
      mainActions: [...mainActions.values()].filter((names) => names.length > 1),
      sideways: document.documentElement.scrollWidth - width,
      controls: [...document.querySelectorAll(controls)]
        .filter((control) => {
          const box = control.getBoundingClientRect();
          const isForScreenReaders = box.width <= 1;
          return !isForScreenReaders && (box.left < 0 || box.right > width);
        })
        .map((control) => control.outerHTML),
    };
  });
  expect(outside).toEqual({ mainActions: [], sideways: 0, controls: [] });
};

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in ${colorScheme}`, { tag: "@phone" }, () => {
    test.use({ colorScheme });

    test("the sign-in page is accessible and fits", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
      await expectGoodLayout(page);
    });

    test("signing in again over an open page is accessible and fits", async ({ page }) => {
      await signIn(page, UserRoleEnum.ADMIN);
      await mockActivity(page, 6, 3);
      // The message is measured when it is there, not while it fades in.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/activity");
      const loadMore = page.getByRole("button", { name: "Load more" });
      await expect(loadMore).toBeVisible();
      await mockFailure(page, "/**", 401, { code: "not_authorized", message: "Authentication is required." });
      await loadMore.click();
      await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible();
      await expectGoodLayout(page);
    });

    test("the question before deleting is accessible and fits", async ({ page }) => {
      await signIn(page, UserRoleEnum.ADMIN);
      await mockData(page);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/example-tasks");
      await page.getByRole("button", { name: `Actions for ${LONG_TEXT}` }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      const remove = page.getByRole("alertdialog").getByRole("button", { name: "Delete task" });
      // Its text has to be readable then as well.
      await remove.hover();
      await expect(remove).toBeInViewport({ ratio: 1 });
      await expectGoodLayout(page);
    });

    for (const { path, ready } of PAGES) {
      test(`${path} is accessible and fits`, async ({ page }) => {
        await signIn(page, UserRoleEnum.ADMIN);
        await mockData(page);
        await page.goto(path);
        await expect(
          page
            .getByLabel(ready)
            .or(page.getByRole("heading", { name: ready }))
            .first(),
        ).toBeVisible();
        await expectGoodLayout(page);
      });
    }
  });
}

test(
  "a long name of the application leaves room for the rest of the bar",
  { tag: "@phone" },
  async ({ page }) => {
    await signIn(page, UserRoleEnum.ADMIN);
    await mockActivity(page, 3, 3);
    await page.goto("/activity");
    await page.getByText("Application", { exact: true }).evaluate((name, text) => {
      name.textContent = text;
    }, LONG_TEXT);
    await expect(page.getByRole("button", { name: "Sign out" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("link", { name: "Activity" })).toBeInViewport({ ratio: 1 });
    await expectGoodLayout(page);
  },
);

test("“Skip to content” leads past the bar", async ({ page }) => {
  await signIn(page, UserRoleEnum.ADMIN);
  await mockActivity(page, 5, 3);
  await page.goto("/activity");
  await expect(page.getByRole("table")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("main").locator(":focus")).toHaveCount(1);
});
