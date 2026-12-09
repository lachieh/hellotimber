import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { color, page } from "@hellotimber/instrument-ui/tokens.stylex";

const styles = stylex.create({
  sheet: {
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: color.ink,
  },
  row: {
    display: "grid",
    gridTemplateColumns: "minmax(6rem, 10rem) minmax(0, 1fr)",
    gap: "1rem",
    paddingTop: "0.5rem",
    paddingBottom: "0.5625rem",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: color.hairline,
    fontVariantNumeric: "tabular-nums",
  },
  term: {
    color: color.ink2,
    fontSize: page.label,
    lineHeight: "1.5rem",
  },
  value: {
    textWrap: "pretty",
  },
});

/** A ruled table of facts, as a product's specifications are set: `<Spec>` rows inside. */
export function SpecSheet({
  label,
  children,
  style,
}: {
  /** What the facts are about, for assistive technology. */
  label?: string;
  children: ReactNode;
  style?: StyleXStyles;
}) {
  return (
    <dl aria-label={label} {...stylex.props(styles.sheet, style)}>
      {children}
    </dl>
  );
}

/** One fact: its name and its value. `style` sets the row, `termStyle` the name, `valueStyle` the value. */
export function Spec({
  term,
  children,
  style,
  termStyle,
  valueStyle,
}: {
  term: ReactNode;
  children: ReactNode;
  style?: StyleXStyles;
  termStyle?: StyleXStyles;
  valueStyle?: StyleXStyles;
}) {
  return (
    <div {...stylex.props(styles.row, style)}>
      <dt {...stylex.props(styles.term, termStyle)}>{term}</dt>
      <dd {...stylex.props(styles.value, valueStyle)}>{children}</dd>
    </div>
  );
}
