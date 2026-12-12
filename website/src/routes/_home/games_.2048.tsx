import { createFileRoute } from "@tanstack/react-router";
import { GAME_2048 } from "../../features/games/2048";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/games_/2048")({
  head: () => sectionHead(GAME_2048),
  component: () => <SectionPage section={GAME_2048} />,
});
