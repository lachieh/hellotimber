import { createFileRoute } from "@tanstack/react-router";
import { CHAT } from "../../content/chat";
import { SectionPage } from "../../home/SectionPage";
import { sectionHead } from "../../home/head";

export const Route = createFileRoute("/_home/chat")({
  head: () => sectionHead(CHAT),
  component: () => <SectionPage section={CHAT} />,
});
