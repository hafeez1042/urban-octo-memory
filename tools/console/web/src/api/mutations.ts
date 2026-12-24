import { useMutation } from "@tanstack/react-query";
import type { ISettings, ITask } from "../../../shared/types.ts";
import { client } from "./client";

export const useCreateTask = () =>
  useMutation({ mutationFn: (body: { title: string; prompt: string }) => client.post<ITask>("/tasks", body) });

export const useImportWorkItem = () =>
  useMutation({ mutationFn: (id: number) => client.post<ITask>(`/azure/work-items/${id}/import`) });

export const useResumeTask = (id: string) =>
  useMutation({ mutationFn: (text: string) => client.post(`/tasks/${id}/resume`, { text }) });

export const useStopTask = (id: string) => useMutation({ mutationFn: () => client.post(`/tasks/${id}/stop`) });

export const useDeleteTask = (id: string) => useMutation({ mutationFn: () => client.delete(`/tasks/${id}`) });

export const useOpenPullRequest = (id: string) =>
  useMutation({ mutationFn: () => client.post<{ pullRequestUrl: string }>(`/tasks/${id}/pull-request`) });

export const useSendMessage = (id?: string) =>
  useMutation({
    mutationFn: (text: string) =>
      id ? client.post(`/chats/${id}/messages`, { text }).then(() => ({ id })) : client.post<{ id: string }>("/chats", { text }),
  });

export const useStopChat = (id?: string) => useMutation({ mutationFn: () => client.post(`/chats/${id}/stop`) });

export const useSaveSettings = () =>
  useMutation({
    mutationFn: (settings: Pick<ISettings, "parallel" | "checks">) => client.patch("/settings", settings),
  });

export interface IAzureInput {
  organizationUrl: string;
  project: string;
  repository: string;
  /** Left out to keep the saved one. */
  token?: string;
}

export const useConnectAzure = () =>
  useMutation({ mutationFn: (input: IAzureInput) => client.post<{ repository: string }>("/azure/connect", input) });

export const useDisconnectAzure = () => useMutation({ mutationFn: () => client.delete("/azure/connect") });

export const usePushBranch = () => useMutation({ mutationFn: () => client.post<{ branch: string }>("/azure/push") });

export const useAddMcpServer = () =>
  useMutation({ mutationFn: (server: { name: string; target: string }) => client.post("/mcp-servers", server) });

export const useRemoveMcpServer = () =>
  useMutation({ mutationFn: (name: string) => client.delete(`/mcp-servers/${encodeURIComponent(name)}`) });
