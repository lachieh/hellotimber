import * as stylex from "@stylexjs/stylex";
import { useContext } from "react";
import { Display, Standfirst } from "../../components/Display";
import { RouteLink } from "../../components/Link";
import { SpecSheet, Spec } from "../../components/SpecSheet";
import { site } from "../../content/site";
import { color, ease, media, page } from "@hellotimber/instrument-ui/tokens.stylex";
import { SectionHeading } from "./SectionDetails";
import { HomeViewContext } from "./view-context";

// Turning a spread is a quick nudge; reduced motion keeps only the fade.
const turn = stylex.keyframes({ from: { opacity: 0.15, translate: "0 0.375rem" } });
const fade = stylex.keyframes({ from: { opacity: 0 } });
const styles = stylex.create({
  spread: {
    display: "grid",
    gap: "1rem",
    maxWidth: { default: "32rem", [media.narrow]: "none" },
    animationName: { default: turn, [media.reducedMotion]: fade },
    animationDuration: { default: "260ms", [media.reducedMotion]: "150ms" },
    animationTimingFunction: ease.out,
  },
  standfirst: { marginBottom: "1rem", maxWidth: "26em" },
  more: { marginTop: "0.75rem", color: color.ink2, fontSize: page.label },
  link: { color: color.ink, fontSize: "1rem", fontWeight: 600 },
});

const INTRO_SPECS = [
  { label: "Model", value: "Nokia 3310" },
  { label: "Display", value: "84 × 48 pixels" },
  { label: "Start", value: "Menu: Enter, or the middle key" },
];

export function Spread() {
  const view = useContext(HomeViewContext);
  const section = view?.kind === "spread" ? view.section : undefined;
  if (section === undefined) {
    return (
      <article {...stylex.props(styles.spread)} key="intro">
        <Display>{site.name}</Display>
        <Standfirst style={styles.standfirst}>{site.tagline}</Standfirst>
        <SpecSheet label="The phone">
          {INTRO_SPECS.map((spec) => (
            <Spec key={spec.label} term={spec.label}>
              {spec.value}
            </Spec>
          ))}
        </SpecSheet>
      </article>
    );
  }
  return (
    <article {...stylex.props(styles.spread)} key={section.id} data-section={section.id}>
      <SectionHeading section={section} standfirstStyle={styles.standfirst} />
      <SpecSheet label={section.label}>
        {section.specs.map((spec) => (
          <Spec key={spec.label} term={spec.label}>
            {spec.value}
          </Spec>
        ))}
      </SpecSheet>
      <div {...stylex.props(styles.more)}>
        <RouteLink to={section.route} style={styles.link}>
          {section.label} <span aria-hidden="true">→</span>
        </RouteLink>
      </div>
    </article>
  );
}
