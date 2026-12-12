import { missingStockGlyphs } from "@heywood.dev/nokia-os";
import { CAROUSEL_TITLE_WIDTH } from "@heywood.dev/nokia-kit/ui/display/carousel";
import { ROW_TEXT_WIDTH } from "@heywood.dev/nokia-kit/ui/display/list-rows";
import { STOCK_FONTS } from "@heywood.dev/nokia-kit/ui/resources";
import { textWidth } from "@heywood.dev/phone-screen";
import { describe, expect, it } from "vite-plus/test";
import { CHAT } from "../contact/chat/content";
import type { Section } from "./section";
import { ROUTED_SECTIONS, SECTIONS } from "./sections";
import { readerPages } from "../phone/lcd";

describe("section records", () => {
  it("cover each section once, routed by id", () => {
    expect(SECTIONS.map((s) => s.id)).toEqual([
      "about",
      "writing",
      "experiments",
      "contact",
      "games",
    ]);
    expect(SECTIONS.map((section) => section.route)).toEqual([
      "/about",
      "/writing",
      "/experiments",
      "/contact",
      "/games",
    ]);
    expect(ROUTED_SECTIONS.find(({ id }) => id === "snake")?.route).toBe("/games/snake");
    expect(CHAT.route).toBe("/contact/chat");
    for (const section of ROUTED_SECTIONS) {
      expect(section.specs.length).toBeGreaterThanOrEqual(2);
      expect(section.specs.length).toBeLessThanOrEqual(4);
      expect(section.description.length).toBeLessThanOrEqual(160);
    }
  });

  it("fit their LCD forms on the stock LCD", () => {
    const topLevelSections: readonly Section[] = SECTIONS;
    for (const section of topLevelSections) {
      expect(missingStockGlyphs(section.label, "large"), `${section.id}: title glyphs`).toEqual([]);
      expect(
        textWidth(STOCK_FONTS.large, section.label),
        `${section.id}: title width in pixels`,
      ).toBeLessThanOrEqual(CAROUSEL_TITLE_WIDTH);
      if (section.kind === "games") {
        for (const game of section.entries) {
          expect(missingStockGlyphs(game.label, "small"), `${game.label}: glyphs`).toEqual([]);
          expect(
            textWidth(STOCK_FONTS.small, game.label),
            `${game.label}: row width in pixels`,
          ).toBeLessThanOrEqual(ROW_TEXT_WIDTH);
        }
      }
      if (section.kind !== "page") continue;
      const { lcd } = section;
      if (lcd.kind === "reader") {
        expect(readerPages(lcd.text).length, `${section.id} reader pages`).toBeLessThanOrEqual(4);
        continue;
      }
      for (const item of lcd.items) {
        const where = `${section.id} › ${item.label}`;
        expect(
          missingStockGlyphs(item.label, "small"),
          `${where}: glyphs missing from the stock font`,
        ).toEqual([]);
        expect(
          textWidth(STOCK_FONTS.small, item.label),
          `${where}: row width in pixels; shorten it with the entry's \`row\``,
        ).toBeLessThanOrEqual(ROW_TEXT_WIDTH);
        if (item.opens.kind === "reader") {
          expect(
            readerPages(item.opens.text).length,
            `${where}: reader pages for "${item.opens.text}"`,
          ).toBeLessThanOrEqual(3);
        }
      }
    }
  });
});
