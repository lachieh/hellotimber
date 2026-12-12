import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { color } from "../tokens/color.stylex";
import { font } from "../tokens/font.stylex";

import { rhythm } from "../tokens/rhythm.stylex";
import { type as typography } from "../tokens/font.stylex";

const styles = stylex.create({
  key: {
    display: "inline-block",
    minWidth: "1.6em",
    paddingBlock: 0,
    paddingInline: "0.35em",
    boxShadow: `inset 0 0 0 1px ${color.ink}`,
    borderRadius: 3,
    fontFamily: font.sans,
    fontSize: typography.label,
    fontWeight: 600,
    lineHeight: rhythm.three,
    fontVariantNumeric: "tabular-nums",
    textAlign: "center",
  },
});

/** A key of the phone or the keyboard, as a keycap. */
export function Kbd({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return <kbd {...stylex.props(styles.key, style)}>{children}</kbd>;
}
