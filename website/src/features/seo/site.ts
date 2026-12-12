import type { RootRouteOptions } from "@tanstack/react-router";
import globalCss from "../../app/global.css?url";
import { jsonLd, openGraphArticle, openGraphWebsite, titleAndDescription } from "@heywood.dev/seo";
import { site } from "../../app/site";
import type { Section } from "../sections/section";
import { postPath, type Post } from "../writing/posts";
import { FEED_LINK } from "./feed-link";

export interface PageHeadInput {
  section?: string; // omit for home
  description: string;
}

export function pageHead(input: PageHeadInput) {
  const title = input.section ? `${site.name} — ${input.section}` : site.name;
  return {
    meta: [
      ...titleAndDescription(title, input.description),
      ...openGraphWebsite({ title, description: input.description }),
    ],
  };
}

export function sectionHead(section: Section) {
  return pageHead({ section: section.label, description: section.description });
}

/** A post's head: its title, description, canonical URL, Open Graph article and JSON-LD. */
export function postHead(post: Post) {
  const url = `${site.url}${postPath(post)}`;
  const title = `${post.title} — ${site.name}`;
  const article = jsonLd({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.summary,
    datePublished: post.date,
    dateModified: post.updated ?? post.date,
    url,
    author: { "@type": "Person", name: site.authorName, url: site.url },
  });
  return {
    meta: [
      ...titleAndDescription(title, post.summary),
      ...openGraphArticle({
        title: post.title,
        description: post.summary,
        url,
        siteName: site.name,
        published: post.date,
        modified: post.updated,
      }),
      { name: "author", content: site.authorName },
    ],
    links: [{ rel: "canonical", href: url }, FEED_LINK],
    scripts: [article],
  };
}

export function personJsonLd() {
  return jsonLd({
    "@context": "https://schema.org",
    "@type": "Person",
    name: site.authorName,
    url: site.url,
    jobTitle: site.jobTitle,
    description: site.tagline,
    sameAs: [...site.sameAs],
  });
}

export const rootHead: NonNullable<RootRouteOptions["head"]> = () => {
  return {
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: site.name,
      },
      {
        name: "description",
        content: site.tagline,
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: globalCss,
      },
      // A build appends the components' StyleX CSS to global.css; the dev server serves it here.
      ...(import.meta.env.DEV ? [{ rel: "stylesheet", href: "/virtual:stylex.css" }] : []),
      {
        rel: "preload",
        href: "/fonts/archivo-latin.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "icon",
        href: "/favicon.svg",
        type: "image/svg+xml",
      },
    ],
  };
};

export function homeHead() {
  return pageHead({ description: site.tagline });
}
