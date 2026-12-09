import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { color, font } from "@hellotimber/instrument-ui/tokens.stylex";

const styles = stylex.create({
  key: {
    display: "inline-block",
    minWidth: "1.6em",
    paddingBlock: 0,
    paddingInline: "0.35em",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: color.ink,
    borderRadius: 3,
    fontFamily: font.sans,
    fontSize: "0.8125rem",
    fontWeight: 600,
    lineHeight: 1.35,
    fontVariantNumeric: "tabular-nums",
    textAlign: "center",
  },
});

/** A key of the phone or the keyboard, as a keycap. */
export function Kbd({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return <kbd {...stylex.props(styles.key, style)}>{children}</kbd>;
}
