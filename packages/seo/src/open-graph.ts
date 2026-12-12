import type { HeadMeta } from "./head";

interface OpenGraphPage {
  title: string;
  description: string;
}

interface OpenGraphArticle extends OpenGraphPage {
  url: string;
  siteName: string;
  published: string;
  modified?: string;
}

function openGraphPage(page: OpenGraphPage, type: "website" | "article"): HeadMeta {
  return [
    { property: "og:title", content: page.title },
    { property: "og:description", content: page.description },
    { property: "og:type", content: type },
  ];
}

export function openGraphWebsite(page: OpenGraphPage): HeadMeta {
  return openGraphPage(page, "website");
}

export function openGraphArticle(article: OpenGraphArticle): HeadMeta {
  return [
    ...openGraphPage(article, "article"),
    { property: "og:url", content: article.url },
    { property: "og:site_name", content: article.siteName },
    { property: "article:published_time", content: article.published },
    ...(article.modified === undefined
      ? []
      : [{ property: "article:modified_time", content: article.modified }]),
  ];
}
