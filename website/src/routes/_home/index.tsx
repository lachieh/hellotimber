import { createFileRoute } from "@tanstack/react-router";
import { site } from "../../content/site";
import { Spread } from "../../features/home/Spread";
import { pageHead } from "../../features/seo/site";

export const Route = createFileRoute("/_home/")({
  head: () => pageHead({ description: site.tagline }),
  component: Spread,
});
