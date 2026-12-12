import * as stylex from "@stylexjs/stylex";

export const font = stylex.defineConsts({
  sans: '"Archivo", "Helvetica Neue", Arial, sans-serif',
});

export const instrumentFont = stylex.defineConsts({
  sans: '"Geist", ui-sans-serif, system-ui, sans-serif',
  mono: '"Geist Mono", ui-monospace, "SF Mono", Menlo, monospace',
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
