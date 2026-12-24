import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { UserRoleEnum } from "@repo/types/lib/schema/user";
import { makeTask, mockActivity, mockTasks, signIn } from "./fixtures/api";

const LONG_TITLE = "Averyveryverylongtitlewithoutanyspaces".repeat(5);

/** Add every new page here: it is checked for accessibility and sideways scrolling, light and dark. */
const PAGES = [
  { path: "/example-tasks", ready: "Search tasks" },
  { path: "/example-tasks/new", ready: "Title" },
  { path: "/activity", ready: "Activity" },
];

for (const colorScheme of ["light", "dark"] as const) {
  for (const { path, ready } of PAGES) {
    test(`${path} is accessible and fits in ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await signIn(page, UserRoleEnum.ADMIN);
      await mockTasks(page, [makeTask(1, { title: LONG_TITLE }), makeTask(2, { completed: true })]);
      await mockActivity(page, 3, 3);
      await page.goto(path);
      await expect(page.getByLabel(ready).or(page.getByRole("heading", { name: ready })).first()).toBeVisible();
      await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);

      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
}
