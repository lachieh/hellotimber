import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  previewFromHtml,
  remarkLinkPreviews,
  type LinkPreview,
} from "../src/writing/link-previews";

const PAGE = `<html><head>
  <title>Fallback &amp; title</title>
  <meta name="description" content="Plain description">
  <meta property="og:title" content="The &quot;real&quot; title">
  <meta content="/cover.png" property="og:image">
  <meta property="og:site_name" content="Example">
</head><body><meta property="og:title" content="not in the head"></body></html>`;

describe("link previews", () => {
  it("read a page's Open Graph tags, falling back to plain HTML", () => {
    expect(previewFromHtml(PAGE, "https://www.example.com/a/b")).toEqual({
      title: 'The "real" title',
      description: "Plain description",
      image: "https://www.example.com/cover.png",
      site: "Example",
    });
    expect(previewFromHtml("<title>Only a title</title>", "https://www.example.com/")).toEqual({
      title: "Only a title",
      site: "example.com",
    });
    expect(previewFromHtml("<p>nothing</p>", "https://example.com/")).toBeNull();
    // Next.js streams a page's metadata into the body, after the head has closed (cal.com).
    expect(
      previewFromHtml(
        '<html><head><meta charset="utf-8"></head><body><title>Chat | Cal.com</title><meta property="og:title" content="Chat | Lachlan"/><meta property="og:site_name" content="Cal.com"/></body></html>',
        "https://cal.com/lachieh/chat",
      ),
    ).toEqual({ title: "Chat | Lachlan", site: "Cal.com" });
  });

  it("fetch only links the cache doesn't have, and put the preview on the link", async () => {
    const cacheFile = join(await mkdtemp(join(tmpdir(), "previews-")), "link-previews.json");
    const cached: LinkPreview = { title: "Cached", site: "a.test" };
    await writeFile(cacheFile, JSON.stringify({ "https://a.test/": cached }));
    const asked: string[] = [];
    const fresh: LinkPreview = { title: "Fresh", site: "b.test" };
    const transform = remarkLinkPreviews({
      cacheFile,
      fetchPage: async (url) => {
        asked.push(url);
        return url === "https://b.test/" ? fresh : undefined;
      },
    });
    const link = (url: string) => ({ type: "link", url, children: [] as never[] });
    const links = [
      link("https://a.test/"),
      link("https://b.test/"),
      link("https://down.test/"),
      link("/local"),
    ];
    await transform({ type: "root", children: links });

    expect(asked).toEqual(["https://b.test/", "https://down.test/"]);
    expect(
      links.map(
        (node) =>
          (node as { data?: { hProperties?: { dataPreview?: string } } }).data?.hProperties
            ?.dataPreview,
      ),
    ).toEqual([JSON.stringify(cached), JSON.stringify(fresh), undefined, undefined]);
    // A page that couldn't be fetched isn't cached, so the next compile tries it again.
    expect(JSON.parse(await readFile(cacheFile, "utf8"))).toEqual({
      "https://a.test/": cached,
      "https://b.test/": fresh,
    });
  });
});
