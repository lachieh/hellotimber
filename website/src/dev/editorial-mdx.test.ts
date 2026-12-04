import { expect, it } from "vite-plus/test";
import { inspectEditorialMdx } from "./editorial-mdx";

const post = (date: string) =>
  `---\ntitle: Nokia\ndate: ${date}\nsummary: A phone\n---\n\nA paragraph.\n`;

it("reads a post's frontmatter block and holds it to the site's rules", async () => {
  expect(await inspectEditorialMdx(post("2026-11-03"), "post.mdx")).toMatchObject({
    frontmatter: "title: Nokia\ndate: 2026-11-03\nsummary: A phone",
  });
  await expect(inspectEditorialMdx(post("soon"), "post.mdx")).rejects.toThrow();
});
