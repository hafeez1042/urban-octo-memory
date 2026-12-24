import { expect, test } from "./fixtures.ts";

test("a chat starts, answers and goes on", async ({ page }) => {
  await page.goto("/chats");
  await expect(page.getByText("No chats yet")).toBeVisible();
  await page.getByRole("link", { name: "New chat" }).click();
  await page.getByLabel("Message Claude").fill("Hello");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("there");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/chats\/[\w-]{36}$/);
  await expect(page.getByLabel("Message Claude")).toHaveValue("");
  const messages = page.getByRole("list", { name: "Messages" }).locator("> li");
  await expect(messages).toHaveText([/Hello\s+there/, /1 step.*Answer to/]);
  await messages.nth(1).getByText("1 step").click();
  await expect(messages.nth(1).getByText("Bash: Look around")).toBeVisible();

  await page.getByLabel("Message Claude").fill("Thanks");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(messages).toHaveCount(4);
  await expect(messages.last().locator("strong")).toHaveText("Thanks");
  await page.getByRole("link", { name: "Chats" }).last().click();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
});

test("an answer can be stopped, and a failure says why", async ({ page }) => {
  await page.goto("/chats/new");
  await page.getByLabel("Message Claude").fill("be slow");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Claude is working…");
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByRole("status")).toHaveCount(0);

  await page.goto("/chats/new");
  await page.getByLabel("Message Claude").fill("break down");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Claude stopped: Something broke");
});

test("what Claude writes is shown as text, never run", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("http://localhost:")) outside.push(request.url());
  });
  page.on("dialog", () => outside.push("a script ran"));
  await page.goto("/chats/new");
  // The fake Claude repeats the first 40 characters.
  for (const text of ['<img src=x onerror="alert(1)">', "![x](https://evil.example/x.png)", "[x](javascript:alert(1))"]) {
    await page.getByLabel("Message Claude").fill(text);
    await page.keyboard.press("Enter");
    await expect(page.getByText("Answer to").last()).toBeVisible();
    await expect(page.getByRole("button", { name: "Send" })).toBeEnabled();
  }
  await expect(page.getByRole("listitem").filter({ hasText: "Answer to" })).toHaveCount(3);
  await expect(page.getByRole("main").locator("img")).toHaveCount(0);
  await expect(page.locator('a[href^="javascript"]')).toHaveCount(0);
  expect(outside).toEqual([]);
});
