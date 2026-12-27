import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { readDevPorts } from "./devPorts.ts";

const ports = readDevPorts(path.resolve(import.meta.dirname, "../../services/core/.env"), process.env);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  // Neither may take the address of a page, such as /assets or /api-keys.
  build: { assetsDir: "_assets" },
  // On the next free port it would look fine, and show the data of another project's API.
  server: { port: ports.web, strictPort: true, proxy: { "/api/": `http://localhost:${ports.api}` } },
});
