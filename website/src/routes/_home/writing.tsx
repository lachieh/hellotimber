import { createFileRoute } from "@tanstack/react-router";
import { WRITING } from "../../features/writing/content";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/writing")({
  head: () => sectionHead(WRITING),
  component: () => <SectionPage section={WRITING} />,
});
