import { createFileRoute, redirect } from "@tanstack/react-router";
import { EXPERIMENTS } from "../../content/experiments";

export const Route = createFileRoute("/_home/now")({
  beforeLoad: () => {
    throw redirect({ to: EXPERIMENTS.route, statusCode: 308, replace: true });
  },
});
