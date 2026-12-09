import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/exp/$")({
  beforeLoad: ({ location }) => {
    throw redirect({ href: `/experiments${location.href.slice("/exp".length)}`, statusCode: 308 });
  },
});
