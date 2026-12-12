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
