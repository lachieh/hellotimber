import { createExperimentRoute } from "@hellotimber/experiments";

export default createExperimentRoute({
  title: "Hellotimber website, 2017",
  row: "Website 2017",
  when: "9 July 2017",
  datetime: "2017-07-09",
  summary: "Move the pointer to make the circles grow.",
  description:
    "An earlier version of this site, rebuilt from the original source. Move the pointer to make the circles grow.",
  layout: "full-bleed",
  subtitle: "9 July 2017",
  writeUp: { slug: "how-i-built-a-nokia-3310", label: "See the related blog post" },
  routes: ["/", "/canvas"],
  async render({ element, signal, router }) {
    const { mount } = await import("./app");
    if (!signal.aborted) return mount(element, router);
  },
});
