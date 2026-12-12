import type { HeadLink } from "@heywood.dev/seo";
import { site } from "../../app/site";

export const FEED_LINK = {
  rel: "alternate",
  type: "application/rss+xml",
  title: `${site.name}: Writing`,
  href: "/rss.xml",
} satisfies HeadLink;
