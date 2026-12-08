import { createFileRoute } from "@tanstack/react-router";
import { experimentFontLinks } from "../../features/experiments/font-links";

export const Route = createFileRoute("/exp")({
  head: () => ({ links: experimentFontLinks }),
});
