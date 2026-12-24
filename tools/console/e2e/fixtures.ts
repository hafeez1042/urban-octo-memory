import { test as base } from "@playwright/test";
import { startConsole, type IConsole } from "../tests/helpers/startConsole.ts";

/** Every test gets its own console, on its own new repository. */
export const test = base.extend<{ app: IConsole }>({
  app: async ({}, use) => {
    const app = await startConsole();
    await app.call("PATCH", "/settings", { checks: ["node -e 0"] });
    await use(app);
    await app.stop();
  },
  baseURL: ({ app }, use) => use(app.url),
});

export { expect } from "@playwright/test";
