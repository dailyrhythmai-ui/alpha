import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/nudges")({
  beforeLoad: () => {
    throw redirect({ to: "/support" });
  },
});