// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { Gallery, GalleryCaption, GalleryItem } from "../src/figures/Gallery";

const content = (html: string) => {
  const element = document.createElement("div");
  element.innerHTML = html;
  return within(element);
};
const slides = (html: string) =>
  content(html)
    .getAllByRole("group")
    .filter((el) => el.getAttribute("aria-label")?.includes(" of "))
    .map((el) => el.getAttribute("aria-label"));
const pages = (html: string) =>
  content(html)
    .getAllByRole("button")
    .map((el) => el.getAttribute("aria-label"));

describe("Gallery", () => {
  it("makes each GalleryItem a slide with its description, named by its label or description", () => {
    const html = renderToStaticMarkup(
      <Gallery caption="Iterations">
        <GalleryItem description="The desk">
          <img src="/a.webp" alt="A desk" />
        </GalleryItem>
        <GalleryItem label="Catalogue" description={<em>The catalogue</em>}>
          <img src="/b.webp" alt="A catalogue" />
        </GalleryItem>
        <GalleryItem>
          <img src="/c.webp" alt="Bare" />
        </GalleryItem>
      </Gallery>,
    );
    expect(slides(html)).toEqual(["1 of 3: The desk", "2 of 3: Catalogue", "3 of 3: Item 3"]);
    expect(pages(html)).toEqual(["Show The desk", "Show Catalogue", "Show Item 3"]);
    expect(content(html).getByText("The catalogue").tagName).toBe("EM");
    expect(html).toMatch(/<figure.*<figcaption[^>]*>Iterations<\/figcaption><\/figure>$/s);
  });

  it("renders a caption child in the figcaption and leaves the slide count unchanged", () => {
    const html = renderToStaticMarkup(
      <Gallery>
        <GalleryItem description="Only">x</GalleryItem>
        <GalleryCaption>
          <a href="https://example.com/">Watch the film</a>
        </GalleryCaption>
      </Gallery>,
    );
    expect(slides(html)).toEqual(["1 of 1: Only"]);
    expect(pages(html)).toEqual(["Show Only"]);
    expect(html).toMatch(
      /<figcaption[^>]*><a href="https:\/\/example.com\/">Watch the film<\/a><\/figcaption>/,
    );
  });

  it("is just the track without a caption, for a figure that frames it", () => {
    const html = renderToStaticMarkup(
      <Gallery>
        <GalleryItem description="Only">x</GalleryItem>
      </Gallery>,
    );
    expect(content(html).getByRole("group", { name: "1 of 1: Only" })).toBeTruthy();
    expect(html).not.toContain("<figure");
  });
});
