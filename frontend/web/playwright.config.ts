import { defineConfig, devices } from "@playwright/test";
import { ENTRA_ENV } from "./e2e/fixtures/entra";

const PORT = Number(process.env.E2E_PORT ?? 4173);
const ENTRA_PORT = PORT + 1;
const isCI = Boolean(process.env.CI);

/** Not in `dist`: a build with development sign-in must never be the one that is deployed. */
const serve = (name: string, port: number, env: Record<string, string>) => {
  const outDir = `node_modules/.e2e/${name}`;
  // Vite allows one at a time, unless told that two are meant.
  const vite = (command: string) => `pnpm exec vite ${command} --outDir ${outDir} --bypass-lock`;
  return {
    command: `${vite("build")} && ${vite("preview")} --config e2e/preview.config.ts --port ${port} --strictPort`,
    env,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  };
};

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"], testIgnore: "entra.spec.ts" },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 360, height: 740 } },
      testIgnore: "entra.spec.ts",
      grep: /@phone/,
    },
    {
      name: "entra",
      use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${ENTRA_PORT}` },
      testMatch: "entra.spec.ts",
    },
  ],
  webServer: [serve("dev", PORT, { VITE_AUTH_MODE: "dev" }), serve("entra", ENTRA_PORT, ENTRA_ENV)],
});
