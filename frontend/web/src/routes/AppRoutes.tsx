import { Link, Navigate, Route, Routes } from "react-router";
import { PermissionEnum } from "@repo/types/src/schema/user";
import { AppShell } from "@repo/ui/patterns/AppShell";
import { Message } from "@repo/ui/patterns/DataState";
import { Button } from "@repo/ui/primitives/button";
import { ActivityPage } from "@/features/activity/ActivityPage";
import { ExampleTaskFormPage } from "@/features/example-tasks/ExampleTaskFormPage";
import { ExampleTasksPage } from "@/features/example-tasks/ExampleTasksPage";
import { useAuth } from "@/providers/AuthProvider";

const NAVIGATION = [
  { to: "/example-tasks", label: "Tasks", permission: PermissionEnum.EXAMPLE_TASK_READ },
  { to: "/activity", label: "Activity", permission: PermissionEnum.AUDIT_LOG_READ },
  // scaffold:navigation
];

const NotFound = () => (
  <Message
    title="Page not found"
    action={
      <Button variant="outline" asChild>
        <Link to="/">Go to start</Link>
      </Button>
    }
  />
);

/** A page the person may not open is not routed, so its address reads as "not found". */
export const AppRoutes = () => {
  const { can, signOut } = useAuth();
  const canWriteTasks = can(PermissionEnum.EXAMPLE_TASK_WRITE);
  return (
    <AppShell
      name="Application"
      navigation={NAVIGATION.filter((item) => can(item.permission))}
      account={
        <Button variant="ghost" size="sm" onClick={() => void signOut()}>
          Sign out
        </Button>
      }
    >
      <Routes>
        <Route index element={<Navigate to="/example-tasks" replace />} />
        <Route path="/example-tasks" element={<ExampleTasksPage />} />
        {canWriteTasks && <Route path="/example-tasks/new" element={<ExampleTaskFormPage />} />}
        {canWriteTasks && <Route path="/example-tasks/:id/edit" element={<ExampleTaskFormPage />} />}
        {can(PermissionEnum.AUDIT_LOG_READ) && <Route path="/activity" element={<ActivityPage />} />}
        {/* scaffold:pages */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AppShell>
  );
};
