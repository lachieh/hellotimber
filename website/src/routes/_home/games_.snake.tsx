import { createFileRoute } from "@tanstack/react-router";
import { SNAKE } from "../../features/games/snake";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/games_/snake")({
  head: () => sectionHead(SNAKE),
  component: () => <SectionPage section={SNAKE} />,
});
