import { rhythm } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { type as typography } from "@heywood.dev/ui/tokens/font.stylex";
import * as stylex from "@stylexjs/stylex";
import { instrument } from "@heywood.dev/ui/tokens/color.stylex";
import { instrumentFont } from "@heywood.dev/ui/tokens/font.stylex";
import { instrumentStyles } from "@heywood.dev/ui/controls/instrument";
import { Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";

import { Catalogue } from "../shell/Catalogue";

const styles = stylex.create({
  frame: {
    position: "fixed",
    inset: "0",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignItems: "stretch",
    minHeight: 0,
    paddingInline: 0,
    paddingBottom: 0,
    gridTemplateRows: "auto minmax(0, 1fr)",
    backgroundColor: instrument.bg,
    color: instrument.text,
    fontFamily: instrumentFont.sans,
    fontSize: typography.label,
    lineHeight: rhythm.three,
    colorScheme: "dark",
    accentColor: instrument.signal,
    caretColor: instrument.signal,
    WebkitFontSmoothing: "antialiased",
  },
  bar: {
    display: "flex",
    alignItems: "center",
    minBlockSize: rhythm.eight,
    gap: rhythm.two,
    paddingTop: "0",
    paddingRight: rhythm.two,
    paddingBottom: "0",
    paddingLeft: rhythm.two,
    boxShadow: `inset 0 -1px ${instrument.line}`,
    backgroundColor: instrument.bg,
    minWidth: "0",
  },
  home: {
    display: "inline-flex",
    alignItems: "center",
    gap: rhythm.step,
    color: { default: instrument.text2, ":hover": instrument.text },
    textDecoration: "none",
    fontWeight: 500,
    letterSpacing: "-0.005em",
    paddingTop: rhythm.step,
    paddingRight: "2px",
    paddingBottom: rhythm.step,
    paddingLeft: "2px",
    transitionProperty: "color",
    transitionDuration: "120ms",
    transitionTimingFunction: "ease-out",
  },
  rule: {
    width: "1px",
    height: rhythm.three,
    backgroundColor: instrument.lineStrong,
  },
  title: {
    display: "flex",
    alignItems: "baseline",
    gap: rhythm.step,
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
    minWidth: "0",
    fontSize: typography.label,
    fontWeight: 600,
    letterSpacing: "-0.01em",
    flexWrap: "wrap",
    overflowWrap: "anywhere",
  },
  subtitle: {
    fontFamily: instrumentFont.mono,
    fontSize: typography.label,
    fontWeight: 400,
    color: instrument.text3,
    fontVariantNumeric: "tabular-nums",
  },
  writeup: {
    marginLeft: "auto",
    display: "inline-flex",
    alignItems: "center",
    gap: rhythm.step,
    color: { default: instrument.text2, ":hover": instrument.text },
    textDecoration: "underline",
    textDecorationColor: { default: instrument.lineStrong, ":hover": instrument.signal },
    textUnderlineOffset: "3px",
  },
  main: {
    position: "relative",
    minHeight: "0",
    minWidth: "0",
  },
  homeLabel: {
    position: { default: null, "@media (max-width: 759px)": "absolute" },
    width: { default: null, "@media (max-width: 759px)": "1px" },
    height: { default: null, "@media (max-width: 759px)": "1px" },
    overflow: { default: null, "@media (max-width: 759px)": "hidden" },
    clip: { default: null, "@media (max-width: 759px)": "rect(0, 0, 0, 0)" },
  },
  loading: {
    position: "absolute",
    inset: "0",
    display: "grid",
    placeItems: "center",
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
    color: instrument.text3,
    fontFamily: instrumentFont.mono,
    fontSize: typography.label,
  },
});

const HOME = { href: "/", back: false };

function backDestination() {
  const { navigation, location } = window;
  if (navigation !== undefined) {
    const index = navigation.currentEntry?.index ?? 0;
    const previous = index > 0 ? navigation.entries()[index - 1]?.url : undefined;
    if (previous?.startsWith(`${location.origin}/`)) return { href: previous, back: true };
    return HOME;
  }

  // The referrer can omit the fragment. Use it as a normal link when the exact
  // history entry is unavailable, so the displayed URL is the one we follow.
  const referrer = document.referrer;
  return window.history.length > 1 && referrer.startsWith(`${location.origin}/`)
    ? { href: referrer, back: false }
    : HOME;
}

/** What the frame's bar says about the experiment inside it. */
export interface Experiment {
  title: string;
  subtitle?: string;
  /** The post about the experiment, by its slug. */
  writeUp?: { slug: string; label: string };
}

/**
 * The thin frame every experiment under `/experiments` shares (plan 32 D17): a Back link,
 * the experiment's title and a link to its write-up.
 */
export function ExpFrame({
  title,
  subtitle,
  writeUp,
  children,
}: Experiment & { children: ReactNode }) {
  const router = useRouter();
  const [backHref, setBackHref] = useState(HOME.href);
  useEffect(() => {
    const update = () => setBackHref(backDestination().href);
    update();
    window.navigation?.addEventListener("currententrychange", update);
    window.addEventListener("pageshow", update);
    return () => {
      window.navigation?.removeEventListener("currententrychange", update);
      window.removeEventListener("pageshow", update);
    };
  }, []);

  function back(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    )
      return;

    const current = backDestination();
    if (!current.back || current.href !== event.currentTarget.href) return;

    event.preventDefault();
    router.history.back();
  }

  return (
    <Catalogue data-page="instrument" columns={1} style={styles.frame}>
      <header {...stylex.props(instrumentStyles.element, styles.bar)}>
        <a
          href={backHref}
          onClick={back}
          {...stylex.props(instrumentStyles.element, instrumentStyles.focus, styles.home)}
        >
          <ArrowLeft
            {...stylex.props(instrumentStyles.element)}
            size={14}
            strokeWidth={1}
            absoluteStrokeWidth
            aria-hidden="true"
          />
          <span {...stylex.props(instrumentStyles.element, styles.homeLabel)}>back</span>
        </a>
        <span aria-hidden="true" {...stylex.props(instrumentStyles.element, styles.rule)} />
        <h1 {...stylex.props(instrumentStyles.element, styles.title)}>
          {title}
          {subtitle !== undefined && (
            <span {...stylex.props(instrumentStyles.element, styles.subtitle)}>{subtitle}</span>
          )}
        </h1>
        {writeUp !== undefined && (
          <Link
            to="/writing/$slug"
            params={{ slug: writeUp.slug }}
            {...stylex.props(instrumentStyles.element, instrumentStyles.focus, styles.writeup)}
          >
            {writeUp.label}
            <ArrowUpRight
              {...stylex.props(instrumentStyles.element)}
              size={14}
              strokeWidth={1}
              absoluteStrokeWidth
              aria-hidden="true"
            />
          </Link>
        )}
      </header>
      <main {...stylex.props(instrumentStyles.element, styles.main)}>{children}</main>
    </Catalogue>
  );
}

export function ExperimentLoading({ children }: { children: ReactNode }) {
  return <p {...stylex.props(instrumentStyles.element, styles.loading)}>{children}</p>;
}
