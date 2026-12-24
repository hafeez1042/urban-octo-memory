import { execFileSync, spawn } from "node:child_process";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";

export const TOKEN = "azure-token";
const AUTHORIZATION = `Basic ${Buffer.from(`:${TOKEN}`).toString("base64")}`;

/** Serves a real bare repository, so a push is a push. */
const serveGit = (request: IncomingMessage, response: ServerResponse, root: string, url: URL) => {
  const child = spawn("git", ["http-backend"], {
    env: {
      ...process.env,
      GIT_PROJECT_ROOT: root,
      GIT_HTTP_EXPORT_ALL: "1",
      REMOTE_USER: "test",
      REQUEST_METHOD: request.method,
      PATH_INFO: url.pathname.replace("/org/Shop/_git/web", "/web.git"),
      QUERY_STRING: url.search.slice(1),
      CONTENT_TYPE: request.headers["content-type"] ?? "",
      HTTP_CONTENT_ENCODING: request.headers["content-encoding"] ?? "",
    },
  });
  request.pipe(child.stdin);
  const chunks: Buffer[] = [];
  child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
  child.on("close", () => {
    const output = Buffer.concat(chunks);
    const split = output.indexOf("\r\n\r\n");
    for (const line of output.subarray(0, split).toString().split("\r\n")) {
      const [name = "", ...rest] = line.split(": ");
      if (name === "Status") response.statusCode = Number.parseInt(rest.join(": "), 10);
      else response.setHeader(name, rest.join(": "));
    }
    response.end(output.subarray(split + 4));
  });
};

const WORK_ITEM = {
  id: 42,
  fields: {
    "System.Title": "Add export",
    "System.WorkItemType": "User Story",
    "System.State": "New",
    "System.Description": "<div>Export the list &amp; totals</div>",
    "Microsoft.VSTS.Common.AcceptanceCriteria": "<p>CSV</p>",
  },
};

const RESPONSES: [RegExp, unknown][] = [
  [/\/wit\/wiql$/, { workItems: [{ id: 42 }] }],
  [/\/wit\/workitems$/, { value: [WORK_ITEM] }],
  [/\/wit\/workitems\/42$/, WORK_ITEM],
  [/\/git\/repositories\/web$/, { name: "web", defaultBranch: "refs/heads/main" }],
  [/\/git\/repositories\/web\/pullrequests$/, { pullRequestId: 7 }],
];

/** Azure names no default branch until something is pushed. */
const EMPTY_REPOSITORY: [RegExp, unknown] = [/\/git\/repositories\/web$/, { name: "web" }];

export const startFakeAzure = async (folder: string) => {
  const repository = path.join(folder, "web.git");
  execFileSync("git", ["init", "--bare", "-q", repository]);
  const bodies: Record<string, unknown>[] = [];
  let isEmpty = false;

  const answerApi = async (request: IncomingMessage, response: ServerResponse, url: URL) => {
    let body = "";
    for await (const chunk of request) body += String(chunk);
    if (body) bodies.push(JSON.parse(body) as Record<string, unknown>);
    const match = (isEmpty ? [EMPTY_REPOSITORY] : RESPONSES).find(([pattern]) => pattern.test(url.pathname));
    response.statusCode = match ? 200 : 404;
    response.end(JSON.stringify(match?.[1] ?? { message: "No such thing" }));
  };

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (request.headers.authorization !== AUTHORIZATION) response.writeHead(401).end();
    else if (url.pathname.includes("/_git/")) serveGit(request, response, folder, url);
    else void answerApi(request, response, url);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/org`,
    repository,
    bodies,
    setEmpty: (value: boolean) => (isEmpty = value),
    close: () => server.close(),
  };
};
