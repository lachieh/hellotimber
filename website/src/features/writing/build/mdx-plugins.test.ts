import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite-plus";
import { expect, it, onTestFinished } from "vite-plus/test";
import { writingFrontmatter, writingMdx } from "./mdx-plugins";

it("keeps draft metadata, prose and imported media out of the production bundle", async () => {
  const root = await mkdtemp(join(tmpdir(), "writing-build-"));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  for (const slug of ["published", "draft"]) {
    const folder = join(root, slug);
    await mkdir(folder);
    await writeFile(
      join(folder, "post.mdx"),
      `---
title: ${slug} title
date: 2026-01-01
summary: Short summary
draft: ${slug === "draft"}
---

import clip from "./${slug}.mp3";

${slug} text

<audio src={clip} />
`,
    );
    await writeFile(join(folder, slug + ".mp3"), slug);
  }
  await writeFile(
    join(root, "entry.js"),
    `
    console.log(import.meta.glob("./*/post.mdx", {eager: true, import: "default"}));
    console.log(import.meta.glob("./*/post.mdx", {eager: true, query: "?frontmatter", import: "default"}));
  `,
  );
  await build({
    root,
    configFile: false,
    logLevel: "silent",
    plugins: [
      writingFrontmatter(),
      writingMdx({ cacheOnly: true, cacheFile: join(root, "cache.json") }),
    ],
    build: {
      assetsInlineLimit: 0,
      rolldownOptions: {
        input: join(root, "entry.js"),
        external: ["react/jsx-runtime"],
        output: { entryFileNames: "entry.js", assetFileNames: "[name][extname]" },
      },
    },
  });
  const output = await readFile(join(root, "dist/entry.js"), "utf8");
  const files = await readdir(join(root, "dist"));
  expect(files).toContain("published.mp3");
  expect(files).not.toContain("draft.mp3");
  for (const part of [" title", " text"]) {
    expect(output).toContain("published" + part);
    expect(output).not.toContain("draft" + part);
  }
});
