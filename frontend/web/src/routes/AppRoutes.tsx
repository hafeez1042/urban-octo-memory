import { Link, Navigate, Route, Routes } from "react-router";
import { PermissionEnum } from "@repo/types/src/schema/user";
import { AppShell } from "@repo/ui/patterns/AppShell";
import { Message } from "@repo/ui/patterns/DataState";
import { Button } from "@repo/ui/primitives/button";
import { ActivityPage } from "@/features/activity/ActivityPage";
import { ExampleTaskFormPage } from "@/features/example-tasks/ExampleTaskFormPage";
import { ExampleTasksPage } from "@/features/example-tasks/ExampleTasksPage";
import { useAuth } from "@/providers/AuthProvider";

/** The top bar. The first one a person may open is their start page. */
const NAVIGATION = [
  { to: "/example-tasks", label: "Tasks", permission: PermissionEnum.EXAMPLE_TASK_READ },
  { to: "/activity", label: "Activity", permission: PermissionEnum.AUDIT_LOG_READ },
  // scaffold:navigation
];

/** A page the person may not open is not routed, so its address reads as "not found". */
const PAGES = [
  { path: "/example-tasks", element: <ExampleTasksPage />, permission: PermissionEnum.EXAMPLE_TASK_READ },
  {
    path: "/example-tasks/new",
    element: <ExampleTaskFormPage />,
    permission: PermissionEnum.EXAMPLE_TASK_WRITE,
  },
  {
    path: "/example-tasks/:id/edit",
    element: <ExampleTaskFormPage />,
    permission: PermissionEnum.EXAMPLE_TASK_WRITE,
  },
  { path: "/activity", element: <ActivityPage />, permission: PermissionEnum.AUDIT_LOG_READ },
  // scaffold:pages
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

export const AppRoutes = () => {
  const { can, signOut } = useAuth();
  const navigation = NAVIGATION.filter((item) => can(item.permission));
  const [start] = navigation;
  return (
    <AppShell
      name="Application"
      navigation={navigation}
      account={
        <Button variant="ghost" size="sm" onClick={() => void signOut()}>
          Sign out
        </Button>
      }
    >
      <Routes>
        {start && <Route index element={<Navigate to={start.to} replace />} />}
        {PAGES.filter((page) => can(page.permission)).map(({ path, element }) => (
          <Route key={path} path={path} element={element} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AppShell>
  );
};
