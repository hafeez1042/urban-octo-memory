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
  await expect(page.getByLabel("Message Claude")).toBeFocused();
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
  for (const text of [
    '<img src=x onerror="alert(1)">',
    "![x](https://evil.example/x.png)",
    "[x](javascript:alert(1))",
  ]) {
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

test("a new answer is followed, but not while the person reads further up", async ({ page }) => {
  const field = page.getByLabel("Message Claude");
  const send = async (text: string) => {
    await field.fill(text);
    await page.keyboard.press("Enter");
  };
  const answerTo = (text: string) => page.getByText(`Answer to ${text}`);
  await page.setViewportSize({ width: 800, height: 500 });
  await page.goto("/chats/new");
  for (const text of ["One", "Two", "Three", "Four"]) {
    await send(text);
    await expect(answerTo(text)).toBeInViewport();
    await expect(page.getByRole("button", { name: "Send" })).toBeEnabled();
  }

  await send("take a moment");
  await expect(page.getByText("take a moment", { exact: true })).toBeInViewport();
  await page.mouse.wheel(0, -2000);
  await expect(page.getByText("One", { exact: true }).first()).toBeInViewport();
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(answerTo("take a moment")).not.toBeInViewport();
  await expect(page.getByText("One", { exact: true }).first()).toBeInViewport();
});

test("what is typed while a new chat gets its address is kept", async ({ page }) => {
  await page.route("**/api/chats", async (route) => {
    if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  const field = page.getByLabel("Message Claude");
  await page.goto("/chats");
  await page.getByRole("link", { name: "New chat" }).click();
  await field.fill("Hello");
  await page.keyboard.press("Enter");
  await page.keyboard.type("And one more thing");
  await expect(page).toHaveURL(/\/chats\/[\w-]{36}$/);
  await expect(page.getByText("Answer to Hello")).toBeVisible();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("And one more thing");

  await page.goBack();
  await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
  await page.goForward();
  await expect(page.getByText("Answer to Hello")).toBeVisible();
});

test("what is typed while Claude answers is kept", async ({ page, app }) => {
  const field = page.getByLabel("Message Claude");
  await page.goto("/chats/new");
  await field.fill("Hello");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/chats\/[\w-]{36}$/);
  await expect(page.getByRole("button", { name: "Send" })).toBeEnabled();

  await field.fill("take a moment");
  await page.keyboard.press("Enter");
  await page.keyboard.type("My next question");
  // Not sent yet: Claude is still answering.
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(field).toHaveValue("My next question");

  await app.close();
  await page.keyboard.press("Enter");
  await expect(page.getByText("The console is not running.").first()).toBeVisible();
  await expect(field).toHaveValue("My next question");
});
