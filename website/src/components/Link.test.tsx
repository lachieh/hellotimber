// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { site } from "../content/site";
import { TextLink } from "./Link";

function anchor(props: { href: string; rel?: string }) {
  const html = renderToStaticMarkup(<TextLink {...props}>x</TextLink>);
  const doc = new DOMParser().parseFromString(html, "text/html");
  return doc.querySelector("a")!;
}

describe("TextLink", () => {
  it("opens a link off the site in a new tab, keeping its own rel", () => {
    const link = anchor({ href: "https://github.com/lachieh", rel: "me" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("me noopener");
  });

  it("keeps links within the site in the same tab", () => {
    for (const href of ["/writing", "#fn-1", `${site.url}/about`, "/rss.xml"]) {
      const link = anchor({ href });
      expect(link.hasAttribute("target")).toBe(false);
      expect(link.hasAttribute("rel")).toBe(false);
    }
  });
});
