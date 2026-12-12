import { createFileRoute, notFound } from "@tanstack/react-router";
import { experiments, experimentPathMatches } from "../features/experiments/route";
import { ExperimentMount } from "../features/experiments/ExperimentMount";
import { experimentFontLinks } from "../features/experiments/font-links";
import { phoneAssetLinks } from "../features/phone/asset-links";
import { pageHead } from "../features/seo/site";

export const Route = createFileRoute("/experiments/$experimentSlug/$")({
  loader: ({ params, location }) => {
    const slug = params.experimentSlug;
    const basePath = `/experiments/${slug}`;
    if (!experimentPathMatches(slug, basePath, location.pathname)) {
      throw notFound();
    }
    return { slug, basePath };
  },
  head: ({ loaderData }) => {
    const definition = loaderData && experiments.get(loaderData.slug);
    if (!definition) return {};
    return {
      ...pageHead({ section: definition.title, description: definition.description }),
      links: [...experimentFontLinks, ...phoneAssetLinks],
    };
  },
  component: ExperimentRoute,
});

function ExperimentRoute() {
  const { slug, basePath } = Route.useLoaderData();
  const definition = experiments.get(slug);
  if (!definition) throw notFound();
  return <ExperimentMount key={slug} definition={definition} basePath={basePath} />;
}
