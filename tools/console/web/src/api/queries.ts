import { useQuery } from "@tanstack/react-query";
import type {
  IChat,
  IChatSummary,
  ILogEntry,
  IMcpServer,
  IPlan,
  ISettings,
  ITask,
  IWorkItem,
} from "../../../shared/types.ts";
import { client } from "./client";
import { WORK_ITEMS } from "./queryClient";

export const useTasks = () =>
  useQuery({
    queryKey: ["tasks", "list"],
    queryFn: () => client.get<{ tasks: ITask[]; plan: IPlan | null }>("/tasks"),
    // The plan is written by another process, which sends no live updates.
    refetchInterval: 5000,
  });

export const useTask = (id: string) =>
  useQuery({
    queryKey: ["tasks", id],
    queryFn: () => client.get<{ task: ITask; log: ILogEntry[] }>(`/tasks/${id}`),
  });

export const useChats = () =>
  useQuery({ queryKey: ["chats", "list"], queryFn: () => client.get<IChatSummary[]>("/chats") });

export const useChat = (id?: string) =>
  useQuery({
    queryKey: ["chats", id],
    queryFn: () => client.get<IChat>(`/chats/${id}`),
    enabled: id !== undefined,
  });

export const useSettings = () =>
  useQuery({ queryKey: ["settings"], queryFn: () => client.get<ISettings>("/settings") });

export const useMcpServers = () =>
  useQuery({ queryKey: ["mcp-servers"], queryFn: () => client.get<IMcpServer[]>("/mcp-servers") });

export const useWorkItems = () =>
  useQuery({
    queryKey: [WORK_ITEMS],
    queryFn: () => client.get<IWorkItem[]>("/azure/work-items"),
    staleTime: 60_000,
  });
