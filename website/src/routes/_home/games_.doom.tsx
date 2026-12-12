import { createFileRoute, notFound } from "@tanstack/react-router";
import { DOOM } from "../../features/games/doom";
import { SectionPage } from "../../features/home/SectionPage";
import { sectionHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/games_/doom")({
  loader: () => {
    if (!DOOM) throw notFound();
    return DOOM;
  },
  head: ({ loaderData }) => (loaderData ? sectionHead(loaderData) : {}),
  component: DoomPage,
});

function DoomPage() {
  return <SectionPage section={Route.useLoaderData()} />;
}
