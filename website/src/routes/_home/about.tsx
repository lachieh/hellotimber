import { createFileRoute } from "@tanstack/react-router";
import { ABOUT } from "../../content/about";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/home/head";

export const Route = createFileRoute("/_home/about")({
  head: () => sectionHead(ABOUT),
  component: () => <SectionPage section={ABOUT} />,
});
