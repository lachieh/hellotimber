import { createFileRoute, notFound } from "@tanstack/react-router";

// `/exp` is not a page: the experiments are listed at `/experiments`.
export const Route = createFileRoute("/exp/")({
  beforeLoad: () => {
    throw notFound();
  },
});
