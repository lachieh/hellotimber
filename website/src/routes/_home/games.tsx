import { createFileRoute } from "@tanstack/react-router";
import { GAMES } from "../../features/games/content";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/games")({
  head: () => sectionHead(GAMES),
  component: () => <SectionPage section={GAMES} />,
});
