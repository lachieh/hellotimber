import * as stylex from "@stylexjs/stylex";

export const ease = stylex.defineConsts({
  out: "cubic-bezier(0.16, 1, 0.3, 1)",
});

export const media = stylex.defineConsts({
  narrow: "@media (max-width: 899px)",
  wide: "@media (min-width: 900px)",
  reducedMotion: "@media (prefers-reduced-motion: reduce)",
});

export const page = stylex.defineVars({
  margin: { default: "clamp(1.5rem, 3vw, 3rem)", "@media (max-width: 899px)": "1.25rem" },
  gutter: "clamp(1.5rem, 3.5vw, 4rem)",
  label: "0.8125rem",
  standfirst: "1.25rem",
  display: "clamp(2.5rem, 1.75rem + 2vw, 3.5rem)",
});

export const rhythm = stylex.defineVars({
  step: "0.375rem",
  two: "0.75rem",
  three: "1.125rem",
  four: "1.5rem",
  five: "1.875rem",
  six: "2.25rem",
  seven: "2.625rem",
  eight: "3rem",
  ten: "3.75rem",
  twelve: "4.5rem",
});

export const fields = stylex.defineVars({
  index: "11rem",
  bodyMeasure: "68ch",
  sectionMeasure: "42rem",
  spreadMeasure: "32rem",
});
