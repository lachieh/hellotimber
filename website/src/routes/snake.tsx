import { createFileRoute, redirect } from "@tanstack/react-router";
import { SNAKE } from "../content/snake";

export const Route = createFileRoute("/snake")({
  beforeLoad: () => {
    throw redirect({ to: SNAKE.route, statusCode: 308, replace: true });
  },
});
