import type { ScreenModel } from "@hellotimber/phone-core";
import { describe, expect, it } from "vite-plus/test";
import { ROUTED_SECTIONS, SECTIONS } from "../../content/sections";
import { homeFirmware } from "./firmware";
import {
  highlightedSection,
  onRoute,
  routeOfPhonePath,
  SECTION_PHONE_PATHS,
  SECTION_SLUGS,
  sectionOfRoute,
} from "./routes";

const carousel = (menuNumber: number): ScreenModel =>
  ({ kind: "menu-carousel", menuNumber, label: "" }) as unknown as ScreenModel;
const standby = { kind: "standby" } as unknown as ScreenModel;
const list = { kind: "list" } as unknown as ScreenModel;

describe("the route map", () => {
  it("maps each section's route to its phone path and back", () => {
    for (const section of ROUTED_SECTIONS) {
      const path = SECTION_PHONE_PATHS[section.id];
      expect(sectionOfRoute(section.route)).toBe(section.id);
      expect(routeOfPhonePath(path)).toBe(section.route);
      expect(routeOfPhonePath(`${path}/deeper/still`)).toBe(section.route);
    }
  });

  it("puts standby and the carousel on /", () => {
    expect(routeOfPhonePath("standby")).toBe("/");
    expect(routeOfPhonePath("menu")).toBe("/");
    expect(routeOfPhonePath("menu/contact/hours")).toBe("/contact");
    expect(sectionOfRoute("/")).toBe("home");
  });

  it("knows no other route, the old /menu ones included", () => {
    for (const path of [
      "/work",
      "/chat",
      "/menu",
      "/menu/games/snake",
      "/exp/nokia-emulator",
      "/writing/x",
    ]) {
      expect(sectionOfRoute(path)).toBeUndefined();
    }
  });

  it("ignores a trailing slash", () => {
    expect(onRoute("/about/", "menu/about/tambo")).toBe(true);
    expect(onRoute("/", "menu/about")).toBe(false);
  });

  it("agrees with the firmware's tree", () => {
    const firmware = homeFirmware(() => {});
    expect(firmware.tree.map((node) => node.slug)).toEqual(
      SECTIONS.map((section) => SECTION_SLUGS[section.id]),
    );
    for (const section of ROUTED_SECTIONS) {
      const slugs = SECTION_PHONE_PATHS[section.id].split("/").slice(1);
      let nodes = firmware.tree;
      for (const slug of slugs) {
        const node = nodes.find((n) => n.slug === slug);
        expect(node, `${section.id}: ${slug}`).toBeDefined();
        nodes = node!.children ?? [];
      }
    }
  });

  it("highlights the carousel's item, or the section the phone is in", () => {
    expect(highlightedSection({ path: "menu", screen: carousel(1) })).toBe("about");
    expect(highlightedSection({ path: "menu", screen: carousel(5) })).toBe("snake");
    expect(highlightedSection({ path: "menu/about/tambo", screen: list })).toBe("about");
    expect(highlightedSection({ path: "menu/games/snake", screen: list })).toBe("snake");
    expect(highlightedSection({ path: "standby", screen: standby })).toBeUndefined();
    expect(highlightedSection(undefined)).toBeUndefined();
  });
});
