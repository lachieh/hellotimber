import { rhythm } from "../tokens/rhythm.stylex";
import { type as typography } from "../tokens/font.stylex";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { createContext, use, type ReactNode } from "react";
export const CatalogueMainContext = createContext(false);

const styles = stylex.create({
  display: {
    fontSize: typography.display,
    fontWeight: 600,
    lineHeight: typography.displayLine,
    letterSpacing: "-0.03em",
    textWrap: "balance",
  },
  // Align the heading's capitals, not its line box, with the top of the row.
  capitalsToRow: {
    textBoxTrim: "trim-start",
    textBoxEdge: "cap alphabetic",
    // Replace the trimmed Archivo leading so the following block keeps its grid position.
    paddingBottom: {
      default: null,
      "@supports (text-box-trim: trim-start)": "calc(0.5lh - 0.3646em)",
    },
  },
  standfirst: {
    fontSize: typography.standfirst,
    lineHeight: rhythm.five,
  },
});

/** A page's title, in the display size. */
export function Display({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  const inMain = use(CatalogueMainContext);
  return (
    <h1 {...stylex.props(styles.display, inMain && styles.capitalsToRow, style)}>{children}</h1>
  );
}

/** The sentence under a title that says what the page is. */
export function Standfirst({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return <p {...stylex.props(styles.standfirst, style)}>{children}</p>;
}
