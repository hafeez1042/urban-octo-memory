import type { ITask, IWorkItem } from "../shared/types.ts";
import { UserError } from "./errors.ts";
import { currentBranch, git } from "./git.ts";
import { getSettings } from "./settings.ts";

const API_VERSION = "7.1";
const TIMEOUT_MS = 20_000;
const MAX_WORK_ITEMS = 50;
const SIGN_IN_STATUSES = new Set([203, 302, 401]);
const OPEN_ITEMS_QUERY =
  "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project " +
  "AND [System.State] NOT IN ('Done', 'Closed', 'Removed', 'Completed', 'Resolved') " +
  "ORDER BY [System.ChangedDate] DESC";

const connection = () => {
  const { azure } = getSettings();
  if (!azure.organizationUrl || !azure.project || !azure.repository || !azure.token) {
    throw new UserError("Connect Azure DevOps in Settings first.");
  }
  const projectUrl = `${azure.organizationUrl}/${encodeURIComponent(azure.project)}`;
  const authorization = `Basic ${Buffer.from(`:${azure.token}`).toString("base64")}`;
  return { projectUrl, repository: encodeURIComponent(azure.repository), authorization };
};

const call = async <T>(path: string, body?: unknown): Promise<T> => {
  const { projectUrl, authorization } = connection();
  const url = `${projectUrl}/_apis/${path}${path.includes("?") ? "&" : "?"}api-version=${API_VERSION}`;
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { Authorization: authorization, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => {
    throw new UserError("Azure DevOps cannot be reached. Check the organization URL.", 502);
  });
  if (SIGN_IN_STATUSES.has(response.status)) {
    throw new UserError("Azure DevOps refused the access token. It may be wrong, expired or missing a scope.");
  }
  const result = (await response.json().catch(() => ({}))) as T & { message?: string };
  if (!response.ok) throw new UserError(result.message ?? `Azure DevOps answered ${response.status}.`);
  return result;
};

export const testConnection = async () => {
  const { name } = await call<{ name: string }>(`git/repositories/${connection().repository}`);
  return { repository: name };
};

interface IAzureWorkItem {
  id: number;
  fields: Record<string, string>;
}

export const listWorkItems = async (): Promise<IWorkItem[]> => {
  const { workItems } = await call<{ workItems: { id: number }[] }>(`wit/wiql?$top=${MAX_WORK_ITEMS}`, {
    query: OPEN_ITEMS_QUERY,
  });
  if (workItems.length === 0) return [];
  const ids = workItems.map((item) => item.id).join(",");
  const fields = "System.Title,System.WorkItemType,System.State";
  const { value } = await call<{ value: IAzureWorkItem[] }>(`wit/workitems?ids=${ids}&fields=${fields}`);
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
    .replaceAll("&amp;", "&")
    .trim();

/** The work item as a task: its description followed by its acceptance criteria. */
export const readWorkItem = async (id: number) => {
  const { fields } = await call<IAzureWorkItem>(`wit/workitems/${id}`);
  const description = toPlainText(fields["System.Description"]);
  const criteria = toPlainText(fields["Microsoft.VSTS.Common.AcceptanceCriteria"]);
  return {
    title: fields["System.Title"] ?? `Work item ${id}`,
    prompt: [description, criteria && `Acceptance criteria:\n${criteria}`].filter(Boolean).join("\n\n"),
    workItemId: id,
  };
};

/** The token travels in the environment, so it shows up neither in the process list nor in .git/config. */
const push = (refspec: string) => {
  const { projectUrl, repository, authorization } = connection();
  return git(["push", `${projectUrl}/_git/${repository}`, refspec], undefined, {
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "http.extraHeader",
    GIT_CONFIG_VALUE_0: `Authorization: ${authorization}`,
  });
};

export const pushCurrentBranch = async () => {
  const branch = await currentBranch();
  if (!branch) throw new UserError("Check out a branch first.");
  await push(`refs/heads/${branch}:refs/heads/${branch}`);
  return { branch };
};

/** Pushes the task's branch and opens a pull request into the default branch. */
export const openPullRequest = async (task: ITask): Promise<string> => {
  const { projectUrl, repository } = connection();
  await push(`refs/heads/${task.branch}:refs/heads/${task.branch}`);
  const { defaultBranch } = await call<{ defaultBranch?: string }>(`git/repositories/${repository}`);
  if (!defaultBranch) throw new UserError("The Azure repository is empty. Push your main branch first, in Settings.");
  const { pullRequestId } = await call<{ pullRequestId: number }>(`git/repositories/${repository}/pullrequests`, {
    sourceRefName: `refs/heads/${task.branch}`,
    targetRefName: defaultBranch,
    title: task.title,
    description: task.prompt.slice(0, 4000),
    workItemRefs: task.workItemId ? [{ id: String(task.workItemId) }] : [],
  });
  return `${projectUrl}/_git/${repository}/pullrequest/${pullRequestId}`;
};
