import { rhythm, type as typography } from "../tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { color } from "@hellotimber/instrument-ui/tokens.stylex";

import { formatDate } from "../content/date";
import type { EntryLink } from "../content/section";
import { PageLink, TextLink } from "./Link";

const styles = stylex.create({
  list: { boxShadow: `inset 0 1px ${color.ink}` },
  entry: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto",
    columnGap: rhythm.three,
    alignItems: "first baseline",
    rowGap: rhythm.step,
    paddingTop: rhythm.three,
    paddingInline: 0,
    paddingBottom: rhythm.three,
    boxShadow: `inset 0 -1px ${color.hairline}`,
  },
  title: { fontSize: typography.reading, fontWeight: 600, lineHeight: rhythm.four },
  titleLink: {
    "::before": { content: '""', position: "absolute", inset: 0 },
  },
  when: {
    textAlign: "right",
    whiteSpace: "nowrap",
    color: color.ink2,
    fontSize: typography.label,
    lineHeight: rhythm.three,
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
export function EntryTitle({ children, link, style }: PartProps & { link?: EntryLink }) {
  return (
    <h2 {...stylex.props(styles.title, style)}>
      {link === undefined ? (
        children
      ) : "page" in link ? (
        <PageLink page={link.page} style={styles.titleLink}>
          {children}
        </PageLink>
      ) : (
        <TextLink href={link.href} rel={link.rel} style={styles.titleLink}>
          {children}
        </TextLink>
      )}
    </h2>
  );
}
export function EntryWhen({ children, style }: PartProps) {
  return <p {...stylex.props(styles.when, style)}>{children}</p>;
}
export function EntryDate({ date }: { date: string }) {
  return (
    <time dateTime={date} {...stylex.props(styles.when)}>
      {formatDate(date)}
    </time>
  );
}
export function EntryBody({ children, style }: PartProps) {
  return <p {...stylex.props(styles.body, style)}>{children}</p>;
}
