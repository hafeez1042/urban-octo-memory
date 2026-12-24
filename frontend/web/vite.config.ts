import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  // Neither may take the address of a page, such as /assets or /api-keys.
  build: { assetsDir: "_assets" },
  server: { port: 3021, proxy: { "/api/": "http://localhost:3000" } },
});
