import { escapeXml } from "./xml";

interface RssChannel {
  title: string;
  url: string;
  feedUrl: string;
  description: string;
  language: string;
  lastBuildDate?: Date;
}

interface RssItem {
  title: string;
  url: string;
  description: string;
  published: Date;
}

export function renderRss(channel: RssChannel, items: readonly RssItem[]): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(channel.title)}</title>`,
    `    <link>${escapeXml(channel.url)}</link>`,
    `    <atom:link href="${escapeXml(channel.feedUrl)}" rel="self" type="application/rss+xml"/>`,
    `    <description>${escapeXml(channel.description)}</description>`,
    `    <language>${escapeXml(channel.language)}</language>`,
    ...(channel.lastBuildDate === undefined
      ? []
      : [`    <lastBuildDate>${channel.lastBuildDate.toUTCString()}</lastBuildDate>`]),
    ...items.flatMap((item) => [
      "    <item>",
      `      <title>${escapeXml(item.title)}</title>`,
      `      <link>${escapeXml(item.url)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(item.url)}</guid>`,
      `      <pubDate>${item.published.toUTCString()}</pubDate>`,
      `      <description>${escapeXml(item.description)}</description>`,
      "    </item>",
    ]),
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
