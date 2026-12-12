import { fields, rhythm } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { type as typography } from "@heywood.dev/ui/tokens/font.stylex";
import * as stylex from "@stylexjs/stylex";
import { useContext } from "react";
import { Display, Standfirst } from "@heywood.dev/ui/layout/Display";
import { RouteLink, SpecValue } from "../shell/Link";
import { SpecSheet, Spec } from "@heywood.dev/ui/layout/SpecSheet";
import { color } from "@heywood.dev/ui/tokens/color.stylex";
import { ease, media } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { SectionHeading } from "./SectionDetails";
import type { LiveStats } from "./live-stats/functions";
import { LiveStatsRows } from "./live-stats/LiveStatsRows";
import { useLiveStats } from "./live-stats/use-live-stats";
import { HomeViewContext } from "./view-context";

// Turning a spread is a quick nudge; reduced motion keeps only the fade.
const turn = stylex.keyframes({ from: { opacity: 0.15, translate: "0 0.375rem" } });
const fade = stylex.keyframes({ from: { opacity: 0 } });
const styles = stylex.create({
  spread: {
    display: "grid",
    gap: rhythm.three,
    maxWidth: { default: fields.spreadMeasure, [media.narrow]: "none" },
    animationName: { default: turn, [media.reducedMotion]: fade },
    animationDuration: { default: "260ms", [media.reducedMotion]: "150ms" },
    animationTimingFunction: ease.out,
  },
  standfirst: { marginBottom: rhythm.three, maxWidth: "26em" },
  more: {
    marginTop: rhythm.two,
    color: color.ink2,
    fontSize: typography.label,
    lineHeight: rhythm.four,
  },
  link: { color: color.ink, fontSize: typography.body, fontWeight: 600 },
});

/** The homepage's own opening spread. Its words are this page's alone, not the site's metadata. */
const INTRO = {
  title: "heywood.dev",
  standfirst: "The website of Lachlan Heywood",
  specs: [
    { label: "Model", value: "Nokia 3310" },
    { label: "Display", value: "84 × 48 pixels" },
  ],
};

export function Spread({ initialStats }: { initialStats: LiveStats | null }) {
  const stats = useLiveStats(initialStats);
  const view = useContext(HomeViewContext);
  const section = view?.kind === "spread" ? view.section : undefined;
  if (section === undefined) {
    return (
      <article {...stylex.props(styles.spread)} key="intro">
        <Display>{INTRO.title}</Display>
        <Standfirst style={styles.standfirst}>{INTRO.standfirst}</Standfirst>
        <SpecSheet label="Specifications">
          {INTRO.specs.map((spec) => (
            <Spec key={spec.label} term={spec.label}>
              {spec.value}
            </Spec>
          ))}
          {stats && <LiveStatsRows stats={stats} />}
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
            <SpecValue spec={spec} />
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
