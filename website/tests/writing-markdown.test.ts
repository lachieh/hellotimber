import mdx from "@mdx-js/rollup";
import remarkGfm from "remark-gfm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { PostLink } from "../src/writing/PostLink";
import { remarkAlerts } from "../src/writing/remark-alerts";

async function compile(source: string): Promise<string> {
  const plugin = mdx({ remarkPlugins: [remarkGfm, remarkAlerts], jsx: true }) as unknown as {
    transform: (code: string, id: string) => Promise<{ code: string }>;
  };
  return (await plugin.transform(source, "/post.mdx")).code.replace(/\s+/g, " ");
}

describe("a post's markdown", () => {
  it("renders a GitHub alert as a callout titled by its kind", async () => {
    const code = await compile("> [!WARNING]\n> Mind the gap.\n");
    expect(code).toContain(
      '<_components.aside className="post-callout" data-kind="warning" aria-label="Warning">',
    );
    expect(code).toContain(
      '<_components.p className="post-callout__title">{"Warning"}</_components.p>',
    );
    expect(code).toContain('<_components.div className="post-callout__body">');
    expect(code).toContain('{"Mind the gap."}');
    expect(code).not.toContain("[!WARNING]");
    expect(code).not.toContain("blockquote");
  });

  it("titles an alert with the rest of its first line", async () => {
    const code = await compile("> [!NOTE] TL;DR\n>\n> - one\n> - two\n");
    expect(code).toContain('data-kind="note" aria-label="TL;DR"');
    expect(code).toContain('{"TL;DR"}');
    expect(code).toContain("<_components.ul>");
  });

  it("leaves an ordinary quote a quote", async () => {
    const code = await compile("> [not an alert] just brackets\n");
    expect(code).toContain("<_components.blockquote>");
    expect(code).not.toContain("post-callout");
  });

  it("parses GitHub's tables, strikethrough, task lists and footnotes", async () => {
    const code = await compile(
      "| a | b |\n| - | - |\n| 1 | 2 |\n\n~~gone~~\n\n- [x] done\n\nA claim.[^1]\n\n[^1]: The source.\n",
    );
    expect(code).toContain("<_components.table>");
    expect(code).toContain("<_components.del>");
    expect(code).toContain('type="checkbox"');
    expect(code).toContain("data-footnotes");
  });

  it("renumbers notes in reference order while keeping named targets and backlinks stable", async () => {
    const notes = "\n\n[^firmware]: The original firmware.\n\n[^canvas]: The first site.";
    const before = await compile("First.[^canvas] Next.[^firmware] Again.[^canvas]" + notes);
    const after = await compile("Next.[^firmware] First.[^canvas] Again.[^canvas]" + notes);

    const reference = (name: string, number: number) =>
      `href="#user-content-fn-${name}" id="user-content-fnref-${name}" data-footnote-ref aria-describedby="footnote-label">{"${number}"}`;

    expect(before).toContain(reference("canvas", 1));
    expect(before).toContain(reference("firmware", 2));
    expect(after).toContain(reference("firmware", 1));
    expect(after).toContain(reference("canvas", 2));

    const canvasTarget = '<_components.li id="user-content-fn-canvas">';
    const firmwareTarget = '<_components.li id="user-content-fn-firmware">';
    expect(before.indexOf(canvasTarget)).toBeGreaterThan(-1);
    expect(before.indexOf(firmwareTarget)).toBeGreaterThan(before.indexOf(canvasTarget));
    expect(after.indexOf(firmwareTarget)).toBeGreaterThan(-1);
    expect(after.indexOf(canvasTarget)).toBeGreaterThan(after.indexOf(firmwareTarget));
    expect(after).toContain('id="user-content-fnref-canvas-2" data-footnote-ref');
    expect(after).toContain('href="#user-content-fnref-canvas-2" data-footnote-backref');
  });

  it("gives footnote navigation semantics separate from ordinary links", () => {
    const reference = renderToStaticMarkup(
      createElement(
        PostLink,
        {
          href: "#user-content-fn-canvas",
          "data-footnote-ref": true,
          "aria-describedby": "footnote-label",
        },
        "1",
      ),
    );
    const backlink = renderToStaticMarkup(
      createElement(
        PostLink,
        { href: "#user-content-fnref-canvas", "data-footnote-backref": "" },
        "↩",
      ),
    );
    const ordinary = renderToStaticMarkup(createElement(PostLink, { href: "/writing" }, "Writing"));

    expect(reference).toContain('href="#user-content-fn-canvas"');
    expect(reference).toContain('role="doc-noteref"');
    expect(backlink).toContain('role="doc-backlink"');
    expect(ordinary).toBe('<a href="/writing">Writing</a>');
  });
});
