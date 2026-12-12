import { createFileRoute } from "@tanstack/react-router";
import { CHAT } from "../../content/chat";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/contact_/chat")({
  head: () => sectionHead(CHAT),
  component: () => <SectionPage section={CHAT} />,
});
