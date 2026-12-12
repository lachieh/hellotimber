import { createFileRoute } from "@tanstack/react-router";
import { ABOUT } from "../../features/about/content";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/about")({
  head: () => sectionHead(ABOUT),
  component: () => <SectionPage section={ABOUT} />,
});
