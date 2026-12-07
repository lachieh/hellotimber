import { createFileRoute } from "@tanstack/react-router";
import { GAMES } from "../../content/games";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/home/head";

export const Route = createFileRoute("/_home/games")({
  head: () => sectionHead(GAMES),
  component: () => <SectionPage section={GAMES} />,
});
