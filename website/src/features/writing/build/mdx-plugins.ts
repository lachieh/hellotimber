import mdx from "@mdx-js/rollup";
import rehypeShiki from "@shikijs/rehype";
import { readFile } from "node:fs/promises";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import type { Plugin } from "vite-plus";
import { CATALOGUE_CODE_THEME } from "./code-theme.ts";
import { parseFrontmatter, postHeadings, proseWords, splitFrontmatter } from "../frontmatter.ts";
import { remarkLinkPreviews } from "./link-previews.ts";
import { remarkAlerts } from "./remark-alerts.ts";
import { remarkHeadingIds } from "./remark-heading-ids.ts";

const FRONTMATTER_QUERY = "?frontmatter";

export function writingFrontmatter(): Plugin {
  return {
    name: "heywood.dev:writing-frontmatter",
    enforce: "pre",
    async load(id) {
      const metadata = id.endsWith(`.mdx${FRONTMATTER_QUERY}`);
      const building = this.environment.mode === "build";
      if (!metadata && !(building && id.endsWith("/post.mdx"))) return null;
      const file = metadata ? id.slice(0, -FRONTMATTER_QUERY.length) : id;
      this.addWatchFile(file);
      const source = await readFile(file, "utf8");
      const { block, body } = splitFrontmatter(source);
      // Both eager globs include drafts. Strip them before MDX resolves imports and emits assets.
      if (building && parseFrontmatter(block, file).draft) {
        return metadata ? "export default null;" : "";
      }
      if (!metadata) return source;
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
    remarkRehypeOptions: { footnoteLabelProperties: {} },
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
