import { createFileRoute, notFound } from "@tanstack/react-router";
import { ContributionHistoryContext } from "../../writing/posts/how-i-built-a-nokia-3310/contributions/context";
import { getContributions } from "../../writing/posts/how-i-built-a-nokia-3310/contributions/functions";
import { PostPage } from "../../writing/PostPage";
import { postBySlug } from "../../writing/posts";
import { postHead } from "../../seo";

/** A post (plan 32 D10, D16): the reading layout, without the phone. */
export const Route = createFileRoute("/writing/$slug")({
  loader: async ({ params }) => {
    const post = postBySlug(params.slug);
    if (post === undefined) throw notFound();
    return { post, contributions: await getContributions() };
  },
  head: ({ loaderData }) => (loaderData === undefined ? {} : postHead(loaderData.post)),
  component: PostRoute,
});

function PostRoute() {
  const { post, contributions } = Route.useLoaderData();
  return (
    <ContributionHistoryContext value={contributions}>
      <PostPage post={post} />
    </ContributionHistoryContext>
  );
}
