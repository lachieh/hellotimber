// Link previews for a post's external links: each page's own metadata (og:title, og:image …),
// fetched when the post compiles and kept in a committed cache (link-previews.json, beside this file), so a
// build reads the cache and only a new link is fetched. The remark plugin puts the preview on the
// link as `data-preview` (JSON) for PostLink to show as a card.
import { readFile, writeFile } from "node:fs/promises";

export interface LinkPreview {
  readonly title: string;
  readonly description?: string;
  readonly image?: string;
  readonly site: string;
}

/** What the cache holds per URL: a preview, or `null` when the page has nothing to show. */
export type PreviewCache = Record<string, LinkPreview | null>;

const decode = (text: string) =>
  text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** A page's preview from its HTML: Open Graph first, then Twitter's tags, then plain HTML. */
export function previewFromHtml(html: string, url: string): LinkPreview | null {
  // Meta tags anywhere: Next.js streams a page's metadata into the body (cal.com), so stopping at
  // </head> misses it. The first of each wins.
  const headEnd = html.search(/<\/head>/i);
  const head = headEnd === -1 ? html : html.slice(0, headEnd);
  const meta = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const content = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    const value = content?.[1] ?? content?.[2];
    if (key !== undefined && value !== undefined && !meta.has(key)) meta.set(key, decode(value));
  }
  const pick = (...keys: string[]) => keys.map((key) => meta.get(key)).find((value) => value);
  // The head's <title>, else the first (an <svg>'s own <title> can come before a streamed one).
  const titleIn = (part: string) => /<title[^>]*>([\s\S]*?)<\/title>/i.exec(part)?.[1];
  const titleTag = titleIn(head) ?? titleIn(html);
  const title = pick("og:title", "twitter:title") ?? (titleTag ? decode(titleTag) : undefined);
  if (title === undefined || title === "") return null;
  const description = pick("og:description", "twitter:description", "description");
  const image = pick("og:image:secure_url", "og:image", "twitter:image", "twitter:image:src");
  const host = new URL(url).hostname.replace(/^www\./, "");
  return {
    title,
    ...(description ? { description } : {}),
    ...(image ? { image: new URL(image, url).href } : {}),
    site: pick("og:site_name") ?? host,
  };
}

async function wikipediaDescription(url: string): Promise<string | undefined> {
  const page = new URL(url);
  if (!page.hostname.endsWith(".wikipedia.org") || !page.pathname.startsWith("/wiki/")) return;

  try {
    const title = page.pathname.slice("/wiki/".length);
    const response = await fetch(new URL(`/api/rest_v1/page/summary/${title}`, page), {
      signal: AbortSignal.timeout(3000),
      headers: { "user-agent": "hellotimber-link-preview/1 (+https://hellotimber.com)" },
    });
    if (!response.ok) return;
    const summary: unknown = await response.json();
    if (
      typeof summary === "object" &&
      summary !== null &&
      "extract" in summary &&
      typeof summary.extract === "string"
    ) {
      return summary.extract.replace(/\s+/g, " ").trim() || undefined;
    }
  } catch {
    return undefined;
  }
}

/** Fetch a page's preview; `undefined` when it can't be fetched (try again next time). */
export async function fetchPreview(url: string): Promise<LinkPreview | null | undefined> {
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
      headers: { "user-agent": "hellotimber-link-preview/1 (+https://hellotimber.com)" },
    });
    if (!response.ok) return undefined;
    if (!(response.headers.get("content-type") ?? "").includes("html")) return null;
    // Up to the end of <head>: YouTube's tags come 800 KB into the page.
    const html = (await response.text()).slice(0, 3_000_000);
    const pageUrl = response.url || url;
    const preview = previewFromHtml(html, pageUrl);
    if (preview === null || preview.description !== undefined) return preview;
    const description = await wikipediaDescription(pageUrl);
    return description === undefined ? preview : { ...preview, description };
  } catch {
    return undefined;
  }
}

interface MdNode {
  type: string;
  url?: string;
  children?: MdNode[];
  data?: { hProperties?: Record<string, unknown> };
}

function externalLinks(node: MdNode, into: MdNode[] = []): MdNode[] {
  if (node.type === "link" && /^https?:\/\//.test(node.url ?? "")) into.push(node);
  for (const child of node.children ?? []) externalLinks(child, into);
  return into;
}

let cacheWrites: Promise<unknown> = Promise.resolve();

export function remarkLinkPreviews({
  cacheFile,
  fetchPage = fetchPreview,
}: {
  cacheFile: string;
  fetchPage?: (url: string) => Promise<LinkPreview | null | undefined>;
}) {
  return async (tree: MdNode) => {
    const links = externalLinks(tree);
    if (links.length === 0) return;
    const read = async (): Promise<PreviewCache> =>
      JSON.parse(await readFile(cacheFile, "utf8").catch(() => "{}")) as PreviewCache;
    const cache = await read();
    const missing = [...new Set(links.map((link) => link.url!))].filter((url) => !(url in cache));
    const fetched = await Promise.all(
      missing.map(async (url) => [url, await fetchPage(url)] as const),
    );
    // A page that couldn't be fetched (undefined) isn't cached, so the next compile tries again.
    const found = fetched.flatMap(([url, preview]): [string, LinkPreview | null][] =>
      preview === undefined ? [] : [[url, preview]],
    );
    for (const [url, preview] of found) cache[url] = preview;
    if (found.length > 0) {
      // One write at a time, merged with what's there, keys sorted so the file diffs cleanly.
      cacheWrites = cacheWrites.then(async () => {
        const merged: PreviewCache = { ...(await read()), ...Object.fromEntries(found) };
        const sorted = Object.fromEntries(
          Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)),
        );
        await writeFile(cacheFile, `${JSON.stringify(sorted, null, 2)}\n`);
      });
      await cacheWrites;
    }
    for (const link of links) {
      const preview = cache[link.url!];
      if (!preview) continue;
      link.data = {
        ...link.data,
        hProperties: { ...link.data?.hProperties, dataPreview: JSON.stringify(preview) },
      };
    }
  };
}
