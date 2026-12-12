import { missingStockGlyphs } from "@hellotimber/nokia-os";
import { CAROUSEL_TITLE_WIDTH } from "@hellotimber/nokia-kit/ui/display/carousel";
import { ROW_TEXT_WIDTH } from "@hellotimber/nokia-kit/ui/display/list-rows";
import { STOCK_FONTS } from "@hellotimber/nokia-kit/ui/resources";
import { textWidth } from "@hellotimber/phone-screen";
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
      expect(missingStockGlyphs(section.label, "large")).toEqual([]);
      expect(textWidth(STOCK_FONTS.large, section.label)).toBeLessThanOrEqual(CAROUSEL_TITLE_WIDTH);
      if (section.kind === "games") {
        for (const game of section.entries) {
          expect(missingStockGlyphs(game.label, "small")).toEqual([]);
          expect(textWidth(STOCK_FONTS.small, game.label)).toBeLessThanOrEqual(ROW_TEXT_WIDTH);
        }
      }
      if (section.kind !== "page") continue;
      const { lcd } = section;
      if (lcd.kind === "reader") {
        expect(readerPages(lcd.text).length).toBeLessThanOrEqual(4);
        continue;
      }
      for (const item of lcd.items) {
        expect(missingStockGlyphs(item.label, "small")).toEqual([]);
        expect(textWidth(STOCK_FONTS.small, item.label)).toBeLessThanOrEqual(ROW_TEXT_WIDTH);
        if (item.opens.kind === "reader") {
          expect(readerPages(item.opens.text).length).toBeLessThanOrEqual(3);
        }
      }
    }
  });
});
