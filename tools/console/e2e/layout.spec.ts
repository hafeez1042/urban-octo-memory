import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";
import { seed, SEEDED_CHAT, SEEDED_TASKS } from "../tests/helpers/seed.ts";
import { startConsole, type IConsole } from "../tests/helpers/startConsole.ts";

/** These tests only look, so they can share one console. */
const test = base.extend<object, { seeded: IConsole }>({
  seeded: [
    async ({}, use) => {
      const app = await startConsole(seed);
      await use(app);
      await app.stop();
    },
    { scope: "worker" },
  ],
  baseURL: ({ seeded }, use) => use(seeded.url),
});

const { failed, question, waiting, stopped, done, changed } = SEEDED_TASKS;
const openMenu = (name: string) => async (page: Page) => {
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem").last().click();
};

/** Every screen and dialog: checked for accessibility and sideways scrolling, light and dark. */
const SCREENS: { name: string; path: string; ready: string; open?: (page: Page) => Promise<void> }[] = [
  { name: "tasks", path: "/tasks", ready: "Build plan" },
  { name: "new task", path: "/tasks/new", ready: "What should be done?" },
  { name: "failed task", path: `/tasks/${failed.id}`, ready: "pnpm test" },
  { name: "question", path: `/tasks/${question.id}`, ready: "Every order, or only" },
  { name: "waiting task", path: `/tasks/${waiting.id}`, ready: "Usage limit until" },
  { name: "stopped task", path: `/tasks/${stopped.id}`, ready: "Continue" },
  { name: "finished task", path: `/tasks/${done.id}`, ready: "Build" },
  { name: "task with unsent work", path: `/tasks/${changed.id}`, ready: "Update pull request" },
  { name: "delete dialog", path: `/tasks/${done.id}`, ready: "Build", open: openMenu(done.title) },
  {
    name: "delete dialog of a long title",
    path: `/tasks/${question.id}`,
    ready: "Build",
    open: openMenu(question.title),
  },
  { name: "chats", path: "/chats", ready: "New chat" },
  { name: "chat", path: `/chats/${SEEDED_CHAT}`, ready: "is missing" },
  { name: "new chat", path: "/chats/new", ready: "Send" },
  { name: "settings", path: "/settings", ready: "Test commands" },
  {
    name: "add server dialog",
    path: "/settings",
    ready: "Test commands",
    open: (page) => page.getByRole("button", { name: "Add server" }).click(),
  },
  { name: "remove server dialog", path: "/settings", ready: "Test commands", open: openMenu("files") },
];

for (const colorScheme of ["light", "dark"] as const) {
  for (const { name, path, ready, open } of SCREENS) {
    test(`${name} is accessible and fits in ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(path);
      await expect(page.getByText(ready).first()).toBeVisible();
      await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
      if (open) {
        await open(page);
        const dialog = page.getByRole("dialog").or(page.getByRole("alertdialog"));
        for (const button of await dialog.getByRole("button").all())
          await expect(button).toBeInViewport({ ratio: 1 });
      }

      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
}

test("a new chat has its input at the bottom, and nothing to scroll", async ({ page }) => {
  await page.goto("/chats/new");
  await expect(page.getByLabel("Message Claude")).toBeInViewport({ ratio: 1 });
  const { height, top } = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight - window.innerHeight,
    top: window.innerHeight - (document.querySelector("textarea")?.getBoundingClientRect().bottom ?? 0),
  }));
  expect(height).toBeLessThanOrEqual(0);
  expect(top).toBeLessThan(100);
});

test("every screen can be reached and used with the keyboard", async ({ page }) => {
  await page.goto("/tasks");
  await expect(page.getByText("Build plan")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.getByRole("link", { name: "Settings" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByRole("button", { name: "Add server" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Add server" })).toBeFocused();
});
