import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

/** Beside this file once it is built. */
const FOLDER = path.join(import.meta.dirname, "web");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
};

/**
 * Only this server's own scripts run, whatever a chat or a log contains, and another website cannot
 * show the console inside its own page to have the person click on it.
 */
export const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
    "base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

const readFiles = () => {
  const names = fs.existsSync(FOLDER) ? fs.readdirSync(FOLDER, { recursive: true, encoding: "utf8" }) : [];
  return names.flatMap((name): [string, { type: string; body: Buffer }][] => {
    const type = TYPES[path.extname(name)];
    return type
      ? [[`/${name.replaceAll("\\", "/")}`, { type, body: fs.readFileSync(path.join(FOLDER, name)) }]]
      : [];
  });
};

/**
 * Read once, at the start. So nothing else on the disk can be asked for, and the console keeps working
 * while Claude changes the code it was built from.
 */
const files = new Map(readFiles());

export const servePage = (request: IncomingMessage, response: ServerResponse) => {
  const [pathname = ""] = (request.url ?? "").split("?");
  // Any other address is a screen, which the page itself finds.
  const file = files.get(pathname) ?? files.get("/index.html");
  if (file)
    response.writeHead(200, { "Content-Type": file.type, "Cache-Control": "no-cache" }).end(file.body);
  else response.writeHead(404).end("The page is missing. Build it with: pnpm bundle");
};
