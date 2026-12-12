import { createFileRoute } from "@tanstack/react-router";
import { getLiveStats } from "../../features/home/live-stats/functions";
import { Spread } from "../../features/home/Spread";
import { homeHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/")({
  head: homeHead,
  loader: () => getLiveStats(),
  component: HomeSpread,
});

function HomeSpread() {
  return <Spread initialStats={Route.useLoaderData()} />;
}
