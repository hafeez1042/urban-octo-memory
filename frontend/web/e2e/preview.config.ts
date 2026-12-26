import { readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";

const nginx = readFileSync(path.resolve(import.meta.dirname, "../../../docker/nginx.conf"), "utf8");
const headers = Object.fromEntries(
  [...nginx.matchAll(/add_header (\S+) "([^"]+)"/g)].map(([, name = "", value = ""]) => [name, value]),
);

/** The built app with the headers of production, so these tests notice what they would block. */
export default defineConfig({ preview: { headers } });
