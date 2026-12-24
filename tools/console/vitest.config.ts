import path from "node:path";
import { defineConfig } from "vitest/config";

const resolve = { alias: { "@ui": path.resolve(import.meta.dirname, "ui") } };

export default defineConfig({
  test: {
    projects: [
      {
        resolve,
        test: { name: "console", include: ["{tests,web/tests}/**/*.test.ts"], testTimeout: 30_000 },
      },
      {
        resolve,
        test: { name: "ui", include: ["ui/tests/**/*.test.tsx"], environment: "jsdom", globals: true },
      },
    ],
  },
});
