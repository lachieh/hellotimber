import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { page } from "@hellotimber/instrument-ui/tokens.stylex";

const styles = stylex.create({
  label: { fontSize: page.label, fontWeight: 600, lineHeight: 1.35 },
});

export const inkLabel = styles.label;

export function InkLabel({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return <h2 {...stylex.props(styles.label, style)}>{children}</h2>;
}
