import type { Section, Spec } from "../content/section";
import { SECTIONS } from "../content/sections";

export function SectionHeading({ section }: { section: Section }) {
  return (
    <>
      <h1 className="cat-display">
        <span className="cat-display__num">{SECTIONS.indexOf(section) + 1}</span> {section.label}
      </h1>
      <p className="cat-standfirst">{section.summary}</p>
    </>
  );
}

export function SpecSheet({ specs, label }: { specs: readonly Spec[]; label: string }) {
  return (
    <dl className="cat-specs" aria-label={label}>
      {specs.map((spec) => (
        <div key={spec.label}>
          <dt>{spec.label}</dt>
          <dd>{spec.value}</dd>
        </div>
      ))}
    </dl>
  );
}
