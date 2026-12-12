import { fileURLToPath } from "node:url";
import stylex from "@stylexjs/unplugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, type Plugin } from "vite-plus";
import {
  discoverExperiments,
  experimentPages,
} from "./src/features/experiments/build/discovery.ts";
import { staticPages } from "./src/features/seo/build/pages.ts";
import { localGamePackages } from "./src/features/phone/build/local-games.ts";
import { contributionHistory } from "./src/posts/how-i-built-a-nokia-3310/contributions/build.ts";
import { writingFrontmatter, writingMdx } from "./src/features/writing/build/mdx-plugins.ts";

const config = defineConfig(async ({ command, isPreview }) => {
  const manifest = fileURLToPath(new URL("package.json", import.meta.url));
  const development = command === "serve" && !isPreview && !process.env.VITEST;
  const developmentPlugins: Plugin[] = [];
  if (development) {
    const [
      { devtools },
      { feedbackInbox },
      { inspectEditorialMdx },
      { feedbackThreadFrom, sendFeedback },
      { devIngestKey },
    ] = await Promise.all([
      import("@tanstack/devtools-vite"),
      import("@heywood.dev/dev-feedback/vite"),
      import("./src/features/dev/editorial-mdx.ts"),
      import("@heywood.dev/dev-feedback/thread"),
      import("./src/features/dev/ingest-key.ts"),
    ]);
    if (!process.env.STATUS_INGEST_KEY) {
      process.env.STATUS_INGEST_KEY = devIngestKey(
        fileURLToPath(new URL(".data/dev-ingest-key", import.meta.url)),
      );
      console.info("status pushes take the bearer key in website/.data/dev-ingest-key");
    }
    const thread = feedbackThreadFrom(process.env);
    console.info(
      thread
        ? `feedback notes go to T3 thread ${thread.thread} (FEEDBACK_THREAD=off to stop)`
        : "feedback notes go to .feedback/inbox.jsonl only (set FEEDBACK_THREAD to a T3 thread id)",
    );
    developmentPlugins.push(
      ...devtools(),
      feedbackInbox({
        inbox: fileURLToPath(new URL("../.feedback/inbox.jsonl", import.meta.url)),
        source: fileURLToPath(
          new URL("src/posts/how-i-built-a-nokia-3310/post.mdx", import.meta.url),
        ),
        inspect: inspectEditorialMdx,
        onFeedback: thread
          ? (line) => sendFeedback(thread, line, (message) => console.info(message))
          : undefined,
      }),
    );
  }
  return {
    define: {
      __BUILD_HASH__: JSON.stringify(process.env.BUILD_HASH ?? "devbuild"),
      __SITE_DEVTOOLS__: JSON.stringify(development),
    },
    resolve: {
      tsconfigPaths: true,
      dedupe: ["three", "react", "react-dom", "@react-three/fiber"],
    },
    ssr: {
      // Workspace packages export raw TypeScript and must be bundled for Node.
      noExternal: [
        /^@heywood\.dev\/experiment(?:s|-)/,
        "@heywood.dev/ui",
        "@heywood.dev/telemetry",
        "@heywood.dev/browser-phone",
        "@heywood.dev/phone-core",
        "@heywood.dev/phone-screen",
        "@heywood.dev/phone-3d",
        "@heywood.dev/nokia-os",
        "@heywood.dev/nokia-kit",
        "@heywood.dev/phone-services",
        "@heywood.dev/dev-feedback",
      ],
    },
    plugins: [
      ...developmentPlugins,
      // StyleX compiles each component's styles and appends the CSS to global.css, in layers after
      // its reset.
      stylex.vite({
        useCSSLayers: true,
        cssInjectionTarget: (file) => /(^|\/)global-[\w-]+\.css$/.test(file),
      }),
      contributionHistory(),
      discoverExperiments(manifest),
      // Doom (plan 34, GPL) reaches the site only as its built package file, fetched at run time.
      localGamePackages([
        {
          file: fileURLToPath(
            new URL("../packages/nokia-doom/dist/doom.nokia-game.json", import.meta.url),
          ),
          build: "vp run @heywood.dev/nokia-doom#fetch, or #build with zig",
        },
      ]),
      writingFrontmatter(),
      writingMdx({
        cacheFile: fileURLToPath(
          new URL("src/features/writing/build/link-previews.json", import.meta.url),
        ),
        cacheOnly: command === "serve" || Boolean(process.env.VITEST),
      }),
      tanstackStart(
        command === "build" && process.env.VITE_API_ORIGIN
          ? staticPages(experimentPages(manifest))
          : {},
      ),
      // Nitro expects a build or dev server; Vitest supplies neither.
      ...(process.env.VITEST ? [] : [nitro()]),
      viteReact(),
    ],
    test: {
      environment: "node",
      include: ["src/**/*.test.ts", "src/**/*.test.tsx", "api/**/*.test.ts"],
    },
  };
});

export default config;
