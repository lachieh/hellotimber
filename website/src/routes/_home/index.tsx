import { createFileRoute, Link } from "@tanstack/react-router";
import { useContext } from "react";
import { site } from "../../content/site";
import { SectionHeading, SpecSheet } from "../../home/SectionDetails";
import { HomeViewContext } from "../../home/view-context";
import { pageHead } from "../../seo";

export const Route = createFileRoute("/_home/")({
  head: () => pageHead({ description: site.tagline }),
  component: Spread,
});

const INTRO_SPECS = [
  { label: "Model", value: "Nokia 3310" },
  { label: "Display", value: "84 × 48 pixels" },
  { label: "Start", value: "Menu: Enter, or the middle key" },
];

function Spread() {
  const view = useContext(HomeViewContext);
  const section = view?.kind === "spread" ? view.section : undefined;
  if (section === undefined) {
    return (
      <article className="cat-spread" key="intro">
        <h1 className="cat-display">{site.name}</h1>
        <p className="cat-standfirst">{site.tagline}</p>
        <SpecSheet specs={INTRO_SPECS} label="The phone" />
      </article>
    );
  }
  return (
    <article className="cat-spread" key={section.id} data-section={section.id}>
      <SectionHeading section={section} />
      <SpecSheet specs={section.specs} label={section.label} />
      <div className="cat-more">
        <Link to={section.route}>
          {section.label} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}
