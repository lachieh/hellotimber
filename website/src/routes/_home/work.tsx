import { createFileRoute } from "@tanstack/react-router";
import { WORK } from "../../content/work";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/home/head";

export const Route = createFileRoute("/_home/work")({
  head: () => sectionHead(WORK),
  component: () => <SectionPage section={WORK} />,
});
