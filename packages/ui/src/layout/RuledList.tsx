import { rhythm } from "../tokens/rhythm.stylex";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { color } from "../tokens/color.stylex";

const styles = stylex.create({
  list: { boxShadow: `inset 0 1px ${color.ink}` },
  item: {
    paddingBlock: rhythm.step,
    paddingInline: 0,
    boxShadow: `inset 0 -1px ${color.hairline}`,
  },
});

export function RuledList({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return <ul {...stylex.props(styles.list, style)}>{children}</ul>;
}

export function RuledItem({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return <li {...stylex.props(styles.item, style)}>{children}</li>;
}
