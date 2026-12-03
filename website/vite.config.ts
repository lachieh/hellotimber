import { defineConfig } from "vite-plus";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";

import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import mdx from "@mdx-js/rollup";
import rehypeShiki from "@shikijs/rehype";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite-plus";
import { CATALOGUE_CODE_THEME } from "./src/writing/code-theme.ts";
import { postHeadings, proseWords, splitFrontmatter } from "./src/writing/frontmatter.ts";
import { remarkAlerts } from "./src/writing/remark-alerts.ts";
import { remarkHeadingIds } from "./src/writing/remark-heading-ids.ts";
import { remarkLinkPreviews } from "./src/writing/link-previews.ts";

import { contributionSnapshot } from "./src/writing/contributions/build.ts";

const FRONTMATTER_QUERY = "?frontmatter";

/**
 * `post.mdx?frontmatter`: a post's frontmatter block and word count, without its body, so the
 * Writing list (and the homepage phone, which reads it) doesn't carry every post.
 */
function writingFrontmatter(): Plugin {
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

/**
 * Posts compile from MDX at build time, code highlighted by Shiki into static HTML (no client
 * highlighter). Queried imports (`?frontmatter`) aren't MDX: @mdx-js/rollup drops the query, so
 * they're kept away from it here.
 */
function writingMdx(cacheOnly: boolean): Plugin {
  const plugin = mdx({
    remarkRehypeOptions: { footnoteLabelProperties: { className: ["post-footnotes__label"] } },
    remarkPlugins: [
      remarkFrontmatter,
      remarkGfm,
      remarkAlerts,
      remarkHeadingIds,
      [
        remarkLinkPreviews,
        {
          cacheFile: fileURLToPath(new URL("content/link-previews.json", import.meta.url)),
          // Dev edits and tests read the cache without fetching new previews.
          ...(cacheOnly ? { fetchPage: async () => undefined } : {}),
        },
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
      return id.includes("?") ? null : transform.call(this, code, id);
    },
  } as Plugin;
}

const config = defineConfig(async ({ command, isPreview }) => {
  const development = command === "serve" && !isPreview && !process.env.VITEST;
  const developmentPlugins: Plugin[] = [];
  if (development) {
    const [{ devtools }, { feedbackInbox }] = await Promise.all([
      import("@tanstack/devtools-vite"),
      import("./src/dev/feedback-inbox.ts"),
    ]);
    developmentPlugins.push(
      ...devtools(),
      feedbackInbox({
        inbox: fileURLToPath(new URL("../.feedback/inbox.jsonl", import.meta.url)),
        source: fileURLToPath(
          new URL("content/writing/how-i-built-a-nokia-3310.mdx", import.meta.url),
        ),
      }),
    );
  }
  return {
    // Deterministic build hash for the *#06# IMEI gag (no Date.now()).
    define: {
      __BUILD_HASH__: JSON.stringify(process.env.BUILD_HASH ?? "devbuild"),
      __SITE_DEVTOOLS__: JSON.stringify(development),
    },
    resolve: {
      tsconfigPaths: true,
      dedupe: ["three", "react", "react-dom", "@react-three/fiber"],
    },
    ssr: {
      // raw .ts exports can't be require()'d at SSR runtime — force-bundle the
      // workspace source into the server build. Nitro handles the rest.
      noExternal: [
        "@hellotimber/phone-core",
        "@hellotimber/phone-screen",
        "@hellotimber/phone-3d",
        "@hellotimber/nokia-os",
        "@hellotimber/nokia-kit",
        "@hellotimber/phone-services",
      ],
    },
    // Nitro builds the server output and auto-detects the host (Vercel sets VERCEL
    // in CI → it emits .vercel/output). No deploy script / vercel.json needed.
    // Skip it under Vitest: nitro's dev environment crashes in the test harness
    // (it expects a real dev/build server), and tests never need the server build.
    plugins: [
      ...developmentPlugins,
      tailwindcss(),
      contributionSnapshot(),
      writingFrontmatter(),
      writingMdx(command === "serve" || Boolean(process.env.VITEST)),
      tanstackStart(),
      ...(process.env.VITEST ? [] : [nitro()]),
      viteReact(),
    ],
    test: {
      environment: "node",
      include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    },
  };
});

export default config;
