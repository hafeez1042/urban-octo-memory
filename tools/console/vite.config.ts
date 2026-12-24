import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Names stay the same, so a change to a screen shows up in git as a change and not as other files. */
const names = {
  entryFileNames: "[name].js",
  chunkFileNames: "[name].js",
  assetFileNames: "[name][extname]",
};

export default defineConfig({
  root: "web",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@ui": path.resolve(import.meta.dirname, "ui") } },
  build: {
    outDir: "../dist/web",
    emptyOutDir: true,
    rollupOptions: { output: names },
    // One file is fine: it never travels over a network.
    chunkSizeWarningLimit: 2000,
  },
});
