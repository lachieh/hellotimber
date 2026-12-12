import { renderSitemap } from "@hellotimber/seo";
import { ROUTED_SECTIONS } from "../../content/sections";
import { site } from "../../content/site";
import { POSTS, postPath } from "../writing/posts";

export const SITEMAP_PATHS: readonly string[] = [
  "/",
  ...ROUTED_SECTIONS.map((section) => section.route),
  ...POSTS.map(postPath),
];

export function renderSiteSitemap() {
  return renderSitemap(SITEMAP_PATHS.map((path) => `${site.url}${path === "/" ? "" : path}`));
}
