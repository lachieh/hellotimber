import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { color, page } from "@hellotimber/instrument-ui/tokens.stylex";

const styles = stylex.create({
  list: { borderTopWidth: 1, borderTopStyle: "solid", borderTopColor: color.ink },
  entry: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto",
    columnGap: "1.5rem",
    rowGap: "0.25rem",
    paddingTop: "1rem",
    paddingInline: 0,
    paddingBottom: "1.125rem",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: color.hairline,
  },
  title: { fontSize: "1.0625rem", fontWeight: 600, lineHeight: 1.4 },
  when: {
    color: color.ink2,
    fontSize: page.label,
    lineHeight: "1.4rem",
    fontVariantNumeric: "tabular-nums",
  },
  body: { gridColumn: "1 / -1" },
});

type PartProps = { children: ReactNode; style?: StyleXStyles };
export function DatedEntries({ children, style }: PartProps) {
  return <ul {...stylex.props(styles.list, style)}>{children}</ul>;
}
export function DatedEntry({ children, style }: PartProps) {
  return <li {...stylex.props(styles.entry, style)}>{children}</li>;
}
export function EntryTitle({ children, style }: PartProps) {
  return <h2 {...stylex.props(styles.title, style)}>{children}</h2>;
}
export function EntryWhen({ children, style }: PartProps) {
  return <p {...stylex.props(styles.when, style)}>{children}</p>;
}
export function EntryBody({ children, style }: PartProps) {
  return <p {...stylex.props(styles.body, style)}>{children}</p>;
}
