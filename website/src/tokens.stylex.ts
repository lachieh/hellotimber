// The catalogue's palette, type and motion (website/DESIGN.md): paper, ink, one signal colour.
// Light only: it's a printed catalogue, read in daylight. Styles import these; nothing reads a
// custom property by name.
import * as stylex from "@stylexjs/stylex";

export const color = stylex.defineVars({
  paper: "oklch(96.4% 0.004 95)",
  ink: "oklch(21% 0.004 95)",
  /** Secondary text: labels, captions, numbers beside a name. */
  ink2: "oklch(45% 0.005 95)",
  hairline: "oklch(84% 0.005 95)",
  /** The one accent: where the phone is, focus, a lit switch. */
  signal: "oklch(87.5% 0.218 155)",
});

export const font = stylex.defineConsts({
  sans: '"Archivo", "Helvetica Neue", Arial, sans-serif',
});

export const ease = stylex.defineConsts({
  out: "cubic-bezier(0.16, 1, 0.3, 1)",
});

/** The two layouts: one column under 900px, the catalogue's columns from there up. */
export const media = stylex.defineConsts({
  narrow: "@media (max-width: 899px)",
  wide: "@media (min-width: 900px)",
  reducedMotion: "@media (prefers-reduced-motion: reduce)",
});

/** The catalogue page's measures: its margins, the gutter between columns, and its type sizes. */
export const page = stylex.defineVars({
  margin: { default: "clamp(1.5rem, 3vw, 3rem)", "@media (max-width: 899px)": "1.25rem" },
  gutter: "clamp(1.5rem, 3.5vw, 4rem)",
  label: "0.8125rem",
  standfirst: "1.25rem",
  display: "clamp(2.5rem, 1.75rem + 2vw, 3.5rem)",
});

/**
 * The experiments' instrument panel (plan 32 D5): near-black surfaces, the 3310's backlit LCD green
 * as the one signal colour, amber for warnings.
 */
export const instrument = stylex.defineVars({
  bg: "#0a0b0c",
  surface: "#111214",
  surface2: "#17191b",
  surface3: "#1e2023",
  line: "rgba(232, 238, 240, 0.09)",
  lineStrong: "rgba(232, 238, 240, 0.16)",
  text: "#e5e8ea",
  text2: "#a2a8ad",
  text3: "#7c838a",
  signal: "#8fe3a5",
  signalDim: "rgba(143, 227, 165, 0.16)",
  amber: "#f0b44c",
  amberDim: "rgba(240, 180, 76, 0.14)",
});

/** The instrument panel's type: a crisp small sans, and a mono with tabular figures for readouts. */
export const instrumentFont = stylex.defineConsts({
  sans: '"Geist", ui-sans-serif, system-ui, sans-serif',
  mono: '"Geist Mono", ui-monospace, "SF Mono", Menlo, monospace',
});
