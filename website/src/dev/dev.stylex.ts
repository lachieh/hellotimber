import * as stylex from "@stylexjs/stylex";

// These tools overlay the page and keep their own plain palette and type.
export const devColor = stylex.defineVars({
  bg: "#16181b",
  line: "rgba(255, 255, 255, 0.14)",
  text: "#eceef0",
  dim: "#a3a9ae",
  accent: "#4f8cff",
  input: "#0d0e10",
  error: "#ff8a80",
  removed: "#ffaaa4",
  added: "#9fdfab",
});

export const devFont = stylex.defineConsts({
  sans: "ui-sans-serif, system-ui, sans-serif",
  mono: 'ui-monospace, "SF Mono", Menlo, monospace',
});
