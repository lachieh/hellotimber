import { createFileRoute, notFound } from "@tanstack/react-router";
import { PostPage } from "../../features/writing/PostPage";
import { postBySlug } from "../../features/writing/posts";
import { postHead } from "../../features/seo/site";

/** A post (plan 32 D10, D16): the reading layout, without the phone. */
export const Route = createFileRoute("/writing/$slug")({
  loader: ({ params }) => {
    const post = postBySlug(params.slug);
    if (post === undefined) throw notFound();
    return { post };
  },
  head: ({ loaderData }) => (loaderData === undefined ? {} : postHead(loaderData.post)),
  component: PostRoute,
});

function PostRoute() {
  const { post } = Route.useLoaderData();
  return <PostPage post={post} />;
}
