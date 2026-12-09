import { createExperimentRoute } from "@hellotimber/experiments";

export default createExperimentRoute({
  title: "Scatman for twelve Nokia 3310s",
  row: "Scatman",
  when: "Dec 2026",
  datetime: "2026-12-01",
  summary: "A music video for twelve Nokia 3310s.",
  description:
    "A music video for twelve Nokia 3310s: one plays the riff on its buzzer, and every other part is sung, beatboxed or trumpeted by a physical model of a voice.",
  layout: "full-bleed",
  subtitle: "for twelve 3310s and a simulated airway",
  writeUp: { slug: "scatman-for-twelve-nokia-3310s", label: "How it works" },
  async render({ element, signal }) {
    const { mount } = await import("./app");
    if (!signal.aborted) return mount(element);
  },
});
