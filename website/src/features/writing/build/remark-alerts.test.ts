// @vitest-environment jsdom
import { compileFunction } from "node:vm";
import { getByRole } from "@testing-library/dom";
import mdx from "@mdx-js/rollup";
import remarkGfm from "remark-gfm";
import { createElement, type ComponentType } from "react";
import * as runtime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { Callout } from "@heywood.dev/ui/figures/Callout";
import { PostLink } from "../PostLink";
import { remarkAlerts } from "./remark-alerts";

async function compile(source: string): Promise<HTMLElement> {
  const plugin = mdx({
    remarkPlugins: [remarkGfm, remarkAlerts],
    outputFormat: "function-body",
  }) as unknown as {
    transform: (code: string, id: string) => Promise<{ code: string }>;
  };
  const { code } = await plugin.transform(source, "/post.mdx");
  const { default: Content } = compileFunction(code)(runtime) as {
    default: ComponentType<{ components: { Callout: typeof Callout } }>;
  };
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(createElement(Content, { components: { Callout } }));
  return root;
}

describe("a post's markdown", () => {
  it("renders a GitHub alert as a named complementary callout", async () => {
    const root = await compile("> [!WARNING]\n> Mind the gap.\n");
    const aside = getByRole(root, "complementary", { name: "Warning" });
    expect(aside?.getAttribute("aria-label")).toBe("Warning");
    expect(aside?.textContent).toBe("WarningMind the gap.");
    expect(root.querySelector("blockquote")).toBeNull();
  });

  it("titles an alert with the rest of its first line", async () => {
    const root = await compile("> [!NOTE] TL;DR\n>\n> - one\n> - two\n");
    expect(getByRole(root, "complementary", { name: "TL;DR" }).textContent).toContain("one");
    expect([...root.querySelectorAll("li")].map((item) => item.textContent)).toEqual([
      "one",
      "two",
    ]);
  });

  it("leaves an ordinary quote a quote", async () => {
    const root = await compile("> [not an alert] just brackets\n");
    expect(root.querySelector("blockquote")?.textContent?.trim()).toBe(
      "[not an alert] just brackets",
    );
    expect(root.querySelector("aside")).toBeNull();
  });

  it("parses GitHub's tables, strikethrough, task lists and footnotes", async () => {
    const root = await compile(
      "| a | b |\n| - | - |\n| 1 | 2 |\n\n~~gone~~\n\n- [x] done\n\nA claim.[^1]\n\n[^1]: The source.\n",
    );
    expect(root.querySelector("table")?.textContent).toContain("12");
    expect(root.querySelector("del")?.textContent).toBe("gone");
    expect(root.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(true);
    expect(root.querySelector("[data-footnotes]")?.textContent).toContain("The source.");
  });

  it("renumbers notes in reference order while keeping named targets and backlinks stable", async () => {
    const notes = "\n\n[^firmware]: The original firmware.\n\n[^canvas]: The first site.";
    const before = await compile("First.[^canvas] Next.[^firmware] Again.[^canvas]" + notes);
    const after = await compile("Next.[^firmware] First.[^canvas] Again.[^canvas]" + notes);
    const reference = (root: HTMLElement, name: string) =>
      root.querySelector(`[id="user-content-fnref-${name}"]`);
    expect(reference(before, "canvas")?.textContent).toBe("1");
    expect(reference(before, "firmware")?.textContent).toBe("2");
    expect(reference(after, "firmware")?.textContent).toBe("1");
    expect(reference(after, "canvas")?.textContent).toBe("2");
    expect(reference(after, "canvas")?.getAttribute("href")).toBe("#user-content-fn-canvas");
    expect([...before.querySelectorAll("li[id]")].map((item) => item.id)).toEqual([
      "user-content-fn-canvas",
      "user-content-fn-firmware",
    ]);
    expect([...after.querySelectorAll("li[id]")].map((item) => item.id)).toEqual([
      "user-content-fn-firmware",
      "user-content-fn-canvas",
    ]);
    expect(after.querySelector('[id="user-content-fnref-canvas-2"]')).not.toBeNull();
    expect(
      after.querySelector('[href="#user-content-fnref-canvas-2"][data-footnote-backref]'),
    ).not.toBeNull();
  });

  it("gives footnote navigation semantics separate from ordinary links", () => {
    const root = document.createElement("div");
    root.innerHTML = renderToStaticMarkup(
      createElement(
        "div",
        null,
        createElement(
          PostLink,
          {
            href: "#user-content-fn-canvas",
            "data-footnote-ref": true,
            "aria-describedby": "footnote-label",
          },
          "1",
        ),
        createElement(
          PostLink,
          { href: "#user-content-fnref-canvas", "data-footnote-backref": "" },
          "↩",
        ),
        createElement(PostLink, { href: "/writing" }, "Writing"),
      ),
    );
    expect(root.querySelector('[role="doc-noteref"]')?.getAttribute("href")).toBe(
      "#user-content-fn-canvas",
    );
    expect(root.querySelector('[role="doc-backlink"]')?.textContent).toBe("↩");
    const ordinary = root.querySelector('[href="/writing"]');
    expect(ordinary?.textContent).toBe("Writing");
    expect(ordinary?.hasAttribute("role")).toBe(false);
  });
});
