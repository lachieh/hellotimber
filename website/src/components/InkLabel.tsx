import { rhythm, type as typography } from "../tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";

const styles = stylex.create({
  label: { fontSize: typography.label, fontWeight: 600, lineHeight: rhythm.three },
});

export const inkLabel = styles.label;

export function InkLabel({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return <h2 {...stylex.props(styles.label, style)}>{children}</h2>;
}
