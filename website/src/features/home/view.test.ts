import { describe, expect, it } from "vite-plus/test";
import { ROUTED_SECTIONS } from "../../content/sections";
import { homeView } from "./view";

describe("the homepage view", () => {
  it("shows / as the highlighted item's spread, or the introduction", () => {
    expect(homeView("/", undefined)).toEqual({ kind: "spread", section: undefined });
    const view = homeView("/", "contact");
    expect(view?.kind === "spread" && view.section?.id).toBe("contact");
  });

  it("docks the phone beside every section, whatever the phone highlights", () => {
    for (const section of ROUTED_SECTIONS) {
      expect(homeView(section.route, "about")).toEqual({ kind: "docked", section });
    }
  });

  it("has no view off the phone's routes", () => {
    expect(homeView("/exp/nokia-emulator", "about")).toBeUndefined();
  });
});
