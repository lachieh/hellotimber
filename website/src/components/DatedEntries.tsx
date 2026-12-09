import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { color, page } from "@hellotimber/instrument-ui/tokens.stylex";

import { formatDate } from "../content/date";
import type { EntryLink } from "../content/section";
import { PageLink, TextLink } from "./Link";

const styles = stylex.create({
  list: { borderTopWidth: 1, borderTopStyle: "solid", borderTopColor: color.ink },
  entry: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto",
    columnGap: "1rem",
    rowGap: "0.25rem",
    paddingTop: "1rem",
    paddingInline: 0,
    paddingBottom: "1.125rem",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: color.hairline,
  },
  title: { fontSize: "1.0625rem", fontWeight: 600, lineHeight: 1.4 },
  titleLink: {
    "::before": { content: '""', position: "absolute", inset: 0 },
  },
  when: {
    textAlign: "right",
    whiteSpace: "nowrap",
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
