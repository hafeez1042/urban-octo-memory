import { AppShell } from "@repo/ui/patterns/AppShell";
import { Toaster } from "@repo/ui/primitives/sonner";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { queryClient } from "./api/queryClient";
import { useSettings } from "./api/queries";
import { useLiveUpdates } from "./api/useLiveUpdates";
import { ChatPage } from "./pages/ChatPage";
import { ChatsPage } from "./pages/ChatsPage";
import { NewTaskPage } from "./pages/NewTaskPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TaskPage } from "./pages/TaskPage";
import { TasksPage } from "./pages/TasksPage";

const NAVIGATION = [
  { to: "/tasks", label: "Tasks" },
  { to: "/chats", label: "Chats" },
  { to: "/settings", label: "Settings" },
];

const Pages = () => {
  const isConnected = useLiveUpdates();
  const { data: settings } = useSettings();
  return (
    <AppShell name={settings?.project ?? "Console"} navigation={NAVIGATION}>
      {!isConnected && (
        <p role="alert" className="mb-6 rounded-lg border border-warning p-3 text-sm">
          The console is not running. Start it with pnpm console.
        </p>
      )}
      <Routes>
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/tasks/new" element={<NewTaskPage />} />
        <Route path="/tasks/:id" element={<TaskPage />} />
        <Route path="/chats" element={<ChatsPage />} />
        <Route path="/chats/new" element={<ChatPage key="new" />} />
        <Route path="/chats/:id" element={<ChatPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/tasks" replace />} />
      </Routes>
    </AppShell>
  );
};

export const App = () => (
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <Pages />
    </BrowserRouter>
    <Toaster />
  </QueryClientProvider>
);
