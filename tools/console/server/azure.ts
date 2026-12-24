import * as z from "zod";
import type { ITask, IWorkItem } from "../shared/types.ts";
import { UserError } from "./errors.ts";
import { currentBranch, git } from "./git.ts";
import { getSettings, saveSettings, type IAzureConnection } from "./settings.ts";

const API_VERSION = "7.1";
const TIMEOUT_MS = 20_000;
const MAX_WORK_ITEMS = 50;
const DESCRIPTION_LENGTH = 4000;
const SIGN_IN_STATUSES = new Set([203, 302, 401]);
const OPEN_ITEMS_QUERY =
  "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project " +
  "AND [System.State] NOT IN ('Done', 'Closed', 'Removed', 'Completed', 'Resolved') " +
  "ORDER BY [System.ChangedDate] DESC";

/** The token travels with every request, so only encrypted, except to this computer itself. */
const isSafeUrl = (value: string) => {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname, username } = new URL(value);
  const isThisComputer = protocol === "http:" && (hostname === "localhost" || hostname === "127.0.0.1");
  return username === "" && (protocol === "https:" || isThisComputer);
};

export const azureInputSchema = z
  .object({
    organizationUrl: z
      .string()
      .trim()
      .max(300)
      .refine(isSafeUrl, "Enter the organization URL, starting with https://.")
      .transform((url) => url.replace(/\/+$/, "")),
    project: z.string().trim().min(1, "Enter the project.").max(100),
    repository: z.string().trim().min(1, "Enter the repository.").max(100),
    token: z.string().trim().min(1).max(500).optional(),
  })
  .strict();

const saved = (): IAzureConnection => {
  const { azure } = getSettings();
  if (!azure.token) throw new UserError("Connect Azure DevOps in Settings first.");
  return azure;
};

const projectUrlOf = ({ organizationUrl, project }: IAzureConnection) =>
  `${organizationUrl}/${encodeURIComponent(project)}`;

const authorizationOf = ({ token }: IAzureConnection) =>
  `Basic ${Buffer.from(`:${token}`).toString("base64")}`;

const call = async <T>(connection: IAzureConnection, path: string, body?: unknown): Promise<T> => {
  const separator = path.includes("?") ? "&" : "?";
  const url = `${projectUrlOf(connection)}/_apis/${path}${separator}api-version=${API_VERSION}`;
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { Authorization: authorizationOf(connection), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => {
    throw new UserError("Azure DevOps cannot be reached. Check the organization URL.", 502);
  });
  if (SIGN_IN_STATUSES.has(response.status)) {
    throw new UserError(
      "Azure DevOps refused the access token. It may be wrong, expired or missing a scope.",
    );
  }
  const result = (await response.json().catch(() => ({}))) as T & { message?: string };
  if (!response.ok) throw new UserError(result.message ?? `Azure DevOps answered ${response.status}.`);
  return result;
};

interface IRepository {
  name: string;
  defaultBranch?: string;
}

const readRepository = (connection: IAzureConnection) =>
  call<IRepository>(connection, `git/repositories/${encodeURIComponent(connection.repository)}`);

/** Saves the connection only when it works, so a typing mistake never replaces a good one. */
export const connect = async ({ token, ...input }: z.infer<typeof azureInputSchema>) => {
  const { azure } = getSettings();
  // A saved token is never sent to another address than the one it was entered for.
  const kept = input.organizationUrl === azure.organizationUrl ? azure.token : "";
  const connection = { ...input, token: token ?? kept };
  if (!connection.token)
    throw new UserError("Enter the personal access token again: the address changed.", 422);
  const { name } = await readRepository(connection);
  saveSettings({ azure: connection });
  return { repository: name };
};

interface IAzureWorkItem {
  id: number;
  fields: Record<string, string>;
}

export const listWorkItems = async (): Promise<IWorkItem[]> => {
  const connection = saved();
  const { workItems } = await call<{ workItems: { id: number }[] }>(
    connection,
    `wit/wiql?$top=${MAX_WORK_ITEMS}`,
    { query: OPEN_ITEMS_QUERY },
  );
  if (workItems.length === 0) return [];
  const ids = workItems.map((item) => item.id).join(",");
  const fields = "System.Title,System.WorkItemType,System.State";
  const { value } = await call<{ value: IAzureWorkItem[] }>(
    connection,
    `wit/workitems?ids=${ids}&fields=${fields}`,
  );
  return value.map((item) => ({
    id: item.id,
    title: item.fields["System.Title"] ?? "",
    type: item.fields["System.WorkItemType"] ?? "",
    state: item.fields["System.State"] ?? "",
  }));
};

const toPlainText = (html = "") =>
  html
    .replaceAll(/<(br|\/p|\/div|\/li)[^>]*>/gi, "\n")
    .replaceAll(/<[^>]+>/g, "")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&")
    .trim();

/** The work item as a task: its description followed by its acceptance criteria. */
export const readWorkItem = async (id: number) => {
  const { fields } = await call<IAzureWorkItem>(saved(), `wit/workitems/${id}`);
  const description = toPlainText(fields["System.Description"]);
  // A bug has these in place of a description.
  const steps = toPlainText(fields["Microsoft.VSTS.TCM.ReproSteps"]);
  const criteria = toPlainText(fields["Microsoft.VSTS.Common.AcceptanceCriteria"]);
  return {
    title: fields["System.Title"] ?? `Work item ${id}`,
    prompt: [
      description,
      steps && `Steps to reproduce:\n${steps}`,
      criteria && `Acceptance criteria:\n${criteria}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
    workItemId: id,
  };
};

/** The token travels in the environment, so it shows up neither in the process list nor in .git/config. */
const push = (connection: IAzureConnection, branch: string) => {
  const url = `${projectUrlOf(connection)}/_git/${encodeURIComponent(connection.repository)}`;
  return git(["push", url, `refs/heads/${branch}:refs/heads/${branch}`], undefined, {
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_COUNT: "2",
    GIT_CONFIG_KEY_0: "http.extraHeader",
    GIT_CONFIG_VALUE_0: `Authorization: ${authorizationOf(connection)}`,
    // A redirect would take the header along to another address.
    GIT_CONFIG_KEY_1: "http.followRedirects",
    GIT_CONFIG_VALUE_1: "false",
  });
};

export const pushCurrentBranch = async () => {
  const connection = saved();
  const branch = await currentBranch();
  if (!branch) throw new UserError("Check out a branch first.");
  await push(connection, branch);
  return { branch };
};

interface IPullRequest {
  pullRequestId: number;
}

/** The one that is still open for this branch. Azure DevOps refuses a second. */
const findPullRequest = async (connection: IAzureConnection, path: string, sourceRefName: string) => {
  const query = new URLSearchParams({
    "searchCriteria.sourceRefName": sourceRefName,
    "searchCriteria.status": "active",
  });
  const { value } = await call<{ value: IPullRequest[] }>(connection, `${path}?${query}`);
  return value[0];
};

/** Pushes the task's branch, and opens a pull request into the default branch unless there is one. */
export const openPullRequest = async (task: ITask): Promise<string> => {
  const connection = saved();
  const { defaultBranch } = await readRepository(connection);
  if (!defaultBranch)
    throw new UserError("The Azure repository is empty. Push your main branch first, in Settings.");
  await push(connection, task.branch);
  const repository = encodeURIComponent(connection.repository);
  const path = `git/repositories/${repository}/pullrequests`;
  const sourceRefName = `refs/heads/${task.branch}`;
  const { pullRequestId } =
    (await findPullRequest(connection, path, sourceRefName)) ??
    (await call<IPullRequest>(connection, path, {
      sourceRefName,
      targetRefName: defaultBranch,
      title: task.title,
      description: task.prompt.slice(0, DESCRIPTION_LENGTH),
      workItemRefs: task.workItemId ? [{ id: String(task.workItemId) }] : [],
    }));
  return `${projectUrlOf(connection)}/_git/${repository}/pullrequest/${pullRequestId}`;
};
