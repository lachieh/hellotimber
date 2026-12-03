import * as stylex from "@stylexjs/stylex";

export const headingMarker = stylex.defineMarker();
export const footnotesMarker = stylex.defineMarker();
export const sideMarker = stylex.defineMarker();

export const callout = stylex.defineVars({
  corners: "0% 0%, 0% 0%, 100% 0%, 100% 0%, 0% 100%, 0% 100%, 100% 100%, 100% 100%",
});
