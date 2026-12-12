import { createFileRoute } from "@tanstack/react-router";
import { Spread } from "../../features/home/Spread";
import { homeHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/")({
  head: homeHead,
  component: Spread,
});
