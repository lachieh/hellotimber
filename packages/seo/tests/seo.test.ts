import { describe, expect, it } from "vite-plus/test";
import { jsonLd, openGraphArticle, renderRss, renderSitemap } from "../src/index";

describe("metadata", () => {
  it("omits the article modification tag when a date is absent", () => {
    const tags = openGraphArticle({
      title: "Field notes",
      description: "Observations",
      url: "https://example.com/notes",
      siteName: "Notebook",
      published: "2026-01-01",
    });
    expect(tags).toContainEqual({ property: "article:published_time", content: "2026-01-01" });
    expect(tags).not.toContainEqual(expect.objectContaining({ property: "article:modified_time" }));
  });

  it("renders schema.org data as a JSON-LD script", () => {
    const data = { "@context": "https://schema.org", "@type": "Person", name: "Ada" } as const;
    const script = jsonLd(data);
    expect(script.type).toBe("application/ld+json");
    expect(JSON.parse(script.children)).toEqual(data);
  });
});

describe("XML", () => {
  const url = "https://example.com/?x=1&y=2";
  const escapedUrl = "https://example.com/?x=1&amp;y=2";

  it("escapes query parameters in sitemap locations", () => {
    expect(renderSitemap([url])).toContain(`<loc>${escapedUrl}</loc>`);
  });

  it("escapes RSS URLs and text and emits RFC 822 item dates", () => {
    const xml = renderRss(
      { title: "A & B", url, feedUrl: url, description: "News", language: "en" },
      [{ title: "First", url, description: "<summary>", published: new Date("2026-01-01Z") }],
    );
    expect(xml).toContain(`href="${escapedUrl}"`);
    expect(xml).toContain("<title>A &amp; B</title>");
    expect(xml).toContain("<description>&lt;summary&gt;</description>");
    expect(xml).toContain("<pubDate>Thu, 01 Jan 2026 00:00:00 GMT</pubDate>");
    expect(xml).not.toContain("lastBuildDate");
  });
});
