import mdx from "@mdx-js/rollup";
import rehypeShiki from "@shikijs/rehype";
import { readFile } from "node:fs/promises";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import type { Plugin } from "vite-plus";
import { CATALOGUE_CODE_THEME } from "./code-theme.ts";
import { postHeadings, proseWords, splitFrontmatter } from "../frontmatter.ts";
import { remarkLinkPreviews } from "./link-previews.ts";
import { remarkAlerts } from "./remark-alerts.ts";
import { remarkHeadingIds } from "./remark-heading-ids.ts";

const FRONTMATTER_QUERY = "?frontmatter";

export function writingFrontmatter(): Plugin {
  return {
    name: "hellotimber:writing-frontmatter",
    enforce: "pre",
    async load(id) {
      if (!id.endsWith(`.mdx${FRONTMATTER_QUERY}`)) return null;
      const file = id.slice(0, -FRONTMATTER_QUERY.length);
      this.addWatchFile(file);
      const { block, body } = splitFrontmatter(await readFile(file, "utf8"));
      return `export default ${JSON.stringify({ block, words: proseWords(body), headings: postHeadings(body) })};`;
    },
  };
}

export function writingMdx({
  cacheFile,
  cacheOnly,
}: {
  cacheFile: string;
  cacheOnly: boolean;
}): Plugin {
  const plugin = mdx({
    remarkRehypeOptions: { footnoteLabelProperties: { className: ["post-footnotes__label"] } },
    remarkPlugins: [
      remarkFrontmatter,
      remarkGfm,
      remarkAlerts,
      remarkHeadingIds,
      [
        remarkLinkPreviews,
        { cacheFile, ...(cacheOnly ? { fetchPage: async () => undefined } : {}) },
      ],
    ],
    rehypePlugins: [
      [rehypeShiki, { theme: CATALOGUE_CODE_THEME, langs: ["ts", "tsx", "css", "sh", "text"] }],
    ],
  }) as Plugin & { transform: (code: string, id: string) => unknown };
  const transform = plugin.transform;
  return {
    ...plugin,
    enforce: "pre",
    transform(code, id) {
      // The MDX plugin drops the query; metadata imports must never compile the post body.
      return id.includes("?") ? null : transform.call(this, code, id);
    },
  } as Plugin;
}
