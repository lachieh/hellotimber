import "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";
import { postStatus } from "../../features/home/live-stats/ingest.server";

export const Route = createFileRoute("/api/status")({
  server: { handlers: { POST: postStatus } },
});
