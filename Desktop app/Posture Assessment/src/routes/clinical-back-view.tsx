import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/clinical-back-view")({
  component: () => <Outlet />,
});
