import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { color } from "@hellotimber/instrument-ui/tokens.stylex";

const styles = stylex.create({
  list: { borderTopWidth: 1, borderTopStyle: "solid", borderTopColor: color.ink },
  item: {
    paddingBlock: "0.5rem",
    paddingInline: 0,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: color.hairline,
  },
});

export function RuledList({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return <ul {...stylex.props(styles.list, style)}>{children}</ul>;
}

export function RuledItem({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return <li {...stylex.props(styles.item, style)}>{children}</li>;
}
