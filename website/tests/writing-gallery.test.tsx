import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { Gallery, GalleryCaption, GalleryItem } from "../src/writing/figures/Gallery";

const slides = (html: string) =>
  [...html.matchAll(/class="fig-gallery__slide"[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
const pages = (html: string) => [...html.matchAll(/aria-label="(Show [^"]*)"/g)].map((m) => m[1]);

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
    expect(html).toContain('<p class="fig-gallery__description"><em>The catalogue</em></p>');
    expect(html).toMatch(
      /<figure class="fig" data-kind="gallery".*<figcaption class="fig-caption">Iterations<\/figcaption><\/figure>$/s,
    );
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
    expect(html).toContain(
      '<figcaption class="fig-caption"><a href="https://example.com/">Watch the film</a></figcaption>',
    );
  });

  it("is just the track without a caption, for a figure that frames it", () => {
    const html = renderToStaticMarkup(
      <Gallery>
        <GalleryItem description="Only">x</GalleryItem>
      </Gallery>,
    );
    expect(html.startsWith('<div class="fig-gallery">')).toBe(true);
    expect(html).not.toContain("<figure");
  });
});
