import { createFileRoute } from "@tanstack/react-router";
import { CONTACT } from "../../features/contact/content";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/contact")({
  head: () => sectionHead(CONTACT),
  component: () => <SectionPage section={CONTACT} />,
});
