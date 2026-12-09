import { createExperimentRoute } from "@hellotimber/experiments";

export default createExperimentRoute({
  title: "Scatman for eight voices",
  row: "Chimera",
  when: "Dec 2026",
  datetime: "2026-12-01",
  summary: "A music video for eight simulated singers.",
  description:
    "A music video sung entirely by a physical model of the voice: eight simulated singers, each on the 3D head that moved to make its sound.",
  layout: "full-bleed",
  subtitle: "for eight simulated voices",
  async render({ element, signal }) {
    const { mount } = await import("./app");
    if (!signal.aborted) return mount(element);
  },
});
