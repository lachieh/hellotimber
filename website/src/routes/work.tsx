import { createFileRoute, redirect } from "@tanstack/react-router";
import { ABOUT } from "../content/about";

export const Route = createFileRoute("/work")({
  beforeLoad: () => {
    throw redirect({ to: ABOUT.route, statusCode: 308, replace: true });
  },
});
