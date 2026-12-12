import { createFileRoute } from "@tanstack/react-router";
import { EXPERIMENTS } from "../../features/experiments/content";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/experiments")({
  head: () => sectionHead(EXPERIMENTS),
  component: () => <SectionPage section={EXPERIMENTS} />,
});
