import { createFileRoute } from "@tanstack/react-router";
import { SNAKE } from "../../content/snake";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/home/head";

export const Route = createFileRoute("/_home/games_/snake")({
  head: () => sectionHead(SNAKE),
  component: () => <SectionPage section={SNAKE} />,
});
