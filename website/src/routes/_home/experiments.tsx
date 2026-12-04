import { createFileRoute } from "@tanstack/react-router";
import { EXPERIMENTS } from "../../content/experiments";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/home/head";

export const Route = createFileRoute("/_home/experiments")({
  head: () => sectionHead(EXPERIMENTS),
  component: () => <SectionPage section={EXPERIMENTS} />,
});
