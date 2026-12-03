import { createFileRoute } from "@tanstack/react-router";
import { SNAKE } from "../../content/snake";
import { SectionPage } from "../../home/SectionPage";
import { sectionHead } from "../../home/head";

export const Route = createFileRoute("/_home/snake")({
  head: () => sectionHead(SNAKE),
  component: () => <SectionPage section={SNAKE} />,
});
