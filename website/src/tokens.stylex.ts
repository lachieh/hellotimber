import * as stylex from "@stylexjs/stylex";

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

export const type = stylex.defineVars({
  label: "0.8125rem",
  body: "1rem",
  reading: "1.0625rem",
  standfirst: "1.25rem",
  heading: "1.5rem",
  display: { default: "3.5rem", "@media (max-width: 899px)": "2.5rem" },
  displayLine: { default: "3.75rem", "@media (max-width: 899px)": "3rem" },
});

export const fields = stylex.defineVars({
  index: "11rem",
  bodyMeasure: "68ch",
  sectionMeasure: "42rem",
  spreadMeasure: "32rem",
});
