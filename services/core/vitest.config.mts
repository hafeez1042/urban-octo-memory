import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: "tests/globalSetup.ts",
    setupFiles: "tests/setup.ts",
    // Files share one database, so they run one after another.
    fileParallelism: false,
    // Loaded by Node, not Vite. Two copies would mean two request contexts.
    server: { deps: { external: [/packages\/(backend|types)\/lib\//] } },
    hookTimeout: 60_000,
    coverage: { provider: "v8", include: ["src/**"], exclude: ["src/server.ts"] },
  },
});
