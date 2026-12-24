import type { IncomingMessage, ServerResponse } from "node:http";
import { ZodError } from "zod";
import { UserError } from "./errors.ts";
import { addLiveClient } from "./live.ts";
import { ROUTES } from "./routes.ts";

const PREFIX = "/api";
const MAX_BODY_BYTES = 200_000;

const matchers = Object.entries(ROUTES).map(([route, handler]) => {
  const [method, path = ""] = route.split(" ");
  return { method, pattern: new RegExp(`^${path.replace(":id", "([^/]+)")}$`), handler };
});

/**
 * Any website you visit can send requests to localhost. Checking Host stops DNS rebinding and
 * checking Origin stops cross-site calls, which matters because this server runs commands.
 */
export const isLocalRequest = (request: IncomingMessage, port: number) => {
  const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
  const { host = "", origin } = request.headers;
  return hosts.includes(host) && (!origin || hosts.some((name) => origin === `http://${name}`));
};

const readBody = async (request: IncomingMessage): Promise<unknown> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new UserError("That is too long.", 413);
    chunks.push(chunk);
  }
  if (size === 0) return {};
  if (!request.headers["content-type"]?.startsWith("application/json")) throw new UserError("Send JSON.", 415);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new UserError("Send valid JSON.");
  }
};

const toFailure = (error: unknown) => {
  if (error instanceof UserError) return { status: error.status, message: error.message };
  if (error instanceof ZodError) {
    const messages = error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    return { status: 422, message: messages.join("\n") };
  }
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  return { status: 500, message: "Something went wrong. See the terminal." };
};

const reply = (response: ServerResponse, status: number, body: unknown) => {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body ?? null));
};

const dispatch = async (request: IncomingMessage, path: string) => {
  for (const { method, pattern, handler } of matchers) {
    const match = method === request.method ? pattern.exec(path) : null;
    if (match) return handler({ id: decodeURIComponent(match[1] ?? ""), body: await readBody(request) });
  }
  throw new UserError("Not found", 404);
};

/** Returns false for requests that belong to the page itself. */
export const handleApi = (request: IncomingMessage, response: ServerResponse): boolean => {
  const { pathname } = new URL(request.url ?? "/", "http://localhost");
  if (!pathname.startsWith(`${PREFIX}/`)) return false;
  const path = pathname.slice(PREFIX.length);
  if (path === "/live") {
    addLiveClient(response);
    return true;
  }
  dispatch(request, path).then(
    (result) => reply(response, 200, result),
    (error: unknown) => {
      const { status, message } = toFailure(error);
      reply(response, status, { message });
    },
  );
  return true;
};
