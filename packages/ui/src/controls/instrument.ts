import * as stylex from "@stylexjs/stylex";
import { instrument } from "../tokens/color.stylex";
import { media } from "../tokens/rhythm.stylex";

export const instrumentStyles = stylex.create({
  element: { scrollbarWidth: "thin", scrollbarColor: `${instrument.lineStrong} transparent` },
  motion: {
    transitionProperty: { default: null, [media.reducedMotion]: "none" },
    transitionDuration: { default: null, [media.reducedMotion]: "0s" },
    transitionTimingFunction: { default: null, [media.reducedMotion]: "ease" },
  },
  focus: {
    outlineStyle: { default: null, ":focus-visible": "solid" },
    outlineWidth: { default: null, ":focus-visible": 1 },
    outlineColor: { default: null, ":focus-visible": instrument.signal },
    outlineOffset: { default: null, ":focus-visible": 2 },
    borderRadius: { default: null, ":focus-visible": 2 },
  },
  scrollbar: {
    "::-webkit-scrollbar": { width: 8, height: 8 },
    "::-webkit-scrollbar-thumb": {
      backgroundColor: instrument.lineStrong,
      borderWidth: 2,
      borderStyle: "solid",
      borderColor: "transparent",
      borderRadius: 8,
      backgroundClip: "padding-box",
    },
  },
});
