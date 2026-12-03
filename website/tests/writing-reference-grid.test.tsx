import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { ReferenceGrid } from "../src/writing/figures/ReferenceGrid";
import { REFERENCES } from "../src/writing/figures/references";

describe("ReferenceGrid", () => {
  it("ships a thumbnail and a larger WebP with a description for every reference", () => {
    expect(REFERENCES).toHaveLength(30);
    let bytes = 0;
    for (const reference of REFERENCES) {
      expect(reference.alt.trim().length).toBeGreaterThan(10);
      expect(reference.width).toBeGreaterThan(0);
      expect(reference.height).toBeGreaterThan(0);
      for (const path of [reference.thumbnail, reference.src]) {
        const file = readFileSync(new URL(`../public${path}`, import.meta.url));
        expect(file.toString("ascii", 0, 4)).toBe("RIFF");
        expect(file.toString("ascii", 8, 12)).toBe("WEBP");
        bytes += file.byteLength;
      }
    }
    expect(bytes).toBeLessThan(3_000_000);
  });

  it("renders a numbered figure with lazy images and ordinary links to larger files", () => {
    const html = renderToStaticMarkup(<ReferenceGrid caption="The reference pile." />);
    expect(html).toContain('data-kind="reference-grid"');
    expect(html).toContain('<figcaption class="fig-caption">The reference pile.</figcaption>');
    expect([...html.matchAll(/loading="lazy"/g)]).toHaveLength(REFERENCES.length);
    for (const reference of REFERENCES) {
      expect(html).toContain(`href="${reference.src}"`);
      expect(html).toContain(`src="${reference.thumbnail}"`);
      expect(html).toContain(`alt="${reference.alt}"`);
    }
  });
});
