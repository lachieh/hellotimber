import { createExperimentRoute } from "@hellotimber/experiments";

export default createExperimentRoute({
  title: "Nokia 3310 emulator",
  row: "Nokia 3310",
  datetime: "2026-11-03",
  summary: "Explore the original phone menus and games in a working browser emulator.",
  description:
    "The Nokia 3310's v6.39 firmware, reproduced pixel for pixel and running in your browser, with an inspector, world controls and a studio stage.",
  layout: "full-bleed",
  subtitle: "stock firmware v6.39",
  writeUp: { slug: "how-i-built-a-nokia-3310", label: "How I built it" },
  async render({ element, signal }) {
    const { mount } = await import("./app");
    if (!signal.aborted) return mount(element);
  },
});
