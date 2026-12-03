import { createFileRoute } from "@tanstack/react-router";
import { EXPERIMENTS } from "../../content/experiments";
import { SectionPage } from "../../home/Home";
import { sectionHead } from "../../home/head";

export const Route = createFileRoute("/_home/experiments")({
  head: () => sectionHead(EXPERIMENTS),
  component: () => <SectionPage section={EXPERIMENTS} />,
});
