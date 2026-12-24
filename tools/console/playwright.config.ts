import { defineConfig, devices } from "@playwright/test";

const isCI = Boolean(process.env.CI);

/** Specs start their own console on a throwaway repository, so there is no shared server here. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    // The narrowest phones that are still common.
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 360, height: 740 } },
      testMatch: "layout.spec.ts",
    },
  ],
});
