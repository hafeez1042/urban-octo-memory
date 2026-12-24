import { createServer } from "node:http";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createServer as createVite } from "vite";
import { handleApi, isLocalRequest } from "./api.ts";
import { stopAll } from "./process.ts";
import { startNext } from "./queue.ts";
import { recoverTasks } from "./tasks.ts";

const DEFAULT_PORT = 4400;
const PORT = Number(process.env.CONSOLE_PORT ?? DEFAULT_PORT);
/** Loopback only: this server runs commands and has no sign-in. */
const HOST = "127.0.0.1";

const server = createServer((request, response) => {
  if (!isLocalRequest(request, PORT)) {
    response.writeHead(403).end();
    return;
  }
  if (!handleApi(request, response)) vite.middlewares(request, response);
});

const vite = await createVite({
  configFile: false,
  root: path.resolve(import.meta.dirname, "../web"),
  plugins: [react(), tailwindcss()],
  logLevel: "warn",
  server: {
    middlewareMode: true,
    hmr: { server },
    // Vite serves workspace files by path; the saved token and chats must not be among them.
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.pm/**"] },
  },
});

const shutdown = () => {
  stopAll();
  process.exit(0);
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

server.once("error", (error: NodeJS.ErrnoException) => {
  const isTaken = error.code === "EADDRINUSE";
  process.stderr.write(isTaken ? `Port ${PORT} is in use. Set CONSOLE_PORT.\n` : `${error.message}\n`);
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  recoverTasks();
  startNext();
  process.stdout.write(`Console ready at http://localhost:${PORT}\n`);
});
