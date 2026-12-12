// The Writing feed (RSS 2.0): every published post, newest first.
import { renderRss } from "@hellotimber/seo";
import { site } from "../../content/site";
import { postPath, type Post } from "./posts";

const feedDate = (date: string) => new Date(`${date}T00:00:00Z`);

export function renderFeed(posts: readonly Post[]): string {
  const latest = posts.reduce<string | undefined>(
    (max, post) =>
      max === undefined || (post.updated ?? post.date) > max ? (post.updated ?? post.date) : max,
    undefined,
  );
  return renderRss(
    {
      title: `${site.name}: Writing`,
      url: `${site.url}/writing`,
      feedUrl: `${site.url}/rss.xml`,
      description: "Technical writing by Lachlan Heywood.",
      language: "en",
      lastBuildDate: latest === undefined ? undefined : feedDate(latest),
    },
    posts.map((post) => ({
      url: `${site.url}${postPath(post)}`,
      title: post.title,
      description: post.summary,
      published: feedDate(post.date),
    })),
  );
}
