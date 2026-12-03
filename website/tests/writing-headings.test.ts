import { readFile } from "node:fs/promises";
import mdx from "@mdx-js/rollup";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import { describe, expect, it } from "vite-plus/test";
import { headingSlug, postHeadings, splitFrontmatter } from "../src/writing/frontmatter";
import { remarkAlerts } from "../src/writing/remark-alerts";
import { remarkHeadingIds } from "../src/writing/remark-heading-ids";

async function compiledIds(source: string): Promise<string[]> {
  const plugin = mdx({
    remarkPlugins: [remarkFrontmatter, remarkGfm, remarkAlerts, remarkHeadingIds],
    jsx: true,
  }) as unknown as { transform: (code: string, id: string) => Promise<{ code: string }> };
  const { code } = await plugin.transform(source, "/post.mdx");
  return [...code.matchAll(/<_components\.h[23] id="([^"]+)"/g)].map((match) => match[1]!);
}

describe("a post's headings", () => {
  it("slug their text", () => {
    expect(headingSlug("The Crisis of Worth")).toBe("the-crisis-of-worth");
    expect(headingSlug("I'm just a T9 Dirtbag, Baby")).toBe("im-just-a-t9-dirtbag-baby");
    expect(headingSlug("Café — déjà vu")).toBe("cafe-deja-vu");
    expect(headingSlug("!!!")).toBe("section");
  });

  it("list ## and ###, not those in code, comments or deeper, with repeats made unique", () => {
    const body = [
      "## One",
      "```md",
      "## Not in code",
      "```",
      "{/* ## Not in a comment",
      "## Still not */}",
      "### Two with `code` and a [link](/x)",
      "#### Too deep",
      "## One",
    ].join("\n");
    expect(postHeadings(body)).toEqual([
      { level: 2, text: "One", id: "one" },
      { level: 3, text: "Two with code and a link", id: "two-with-code-and-a-link" },
      { level: 2, text: "One", id: "one-2" },
    ]);
  });

  it("are the ids the compiled post gives its headings, for the real post", async () => {
    const source = await readFile(
      new URL("../content/writing/how-i-built-a-nokia-3310.mdx", import.meta.url),
      "utf8",
    );
    const listed = postHeadings(splitFrontmatter(source).body).map((heading) => heading.id);
    expect(listed.length).toBeGreaterThan(3);
    expect(await compiledIds(source)).toEqual(listed);
  });
});
