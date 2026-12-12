import { rhythm } from "../tokens/rhythm.stylex";
import { type as typography } from "../tokens/font.stylex";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { createContext, use, type ComponentProps, type ReactNode } from "react";
import { color } from "../tokens/color.stylex";
import { focus } from "../tokens/focus";
import { footnotesMarker } from "./Reading.stylex";

/** Lists get a measure only directly in the body or a callout; nested lists stay bare. */
export const ProseContext = createContext<"body" | "nested" | "pre" | "footnotes">("body");
const TableHeadContext = createContext(false);

const styles = stylex.create({
  paragraph: { margin: 0 },
  list: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: rhythm.step,
    paddingLeft: "1.25rem",
  },
  unordered: { listStyleType: "square" },
  ordered: { listStyleType: "decimal" },
  footnoteList: {
    display: "grid",
    gap: rhythm.step,
    paddingInlineStart: "1.5rem",
    listStyleType: "decimal",
  },
  item: { "::marker": { color: color.ink2 } },
  footnoteItem: {
    scrollMarginBlock: "1.5rem",
    position: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "absolute",
    },
    insetInlineStart: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "1.25rem",
    },
    insetInlineEnd: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: 0,
    },
    display: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "list-item",
    },
    paddingBlock: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "0.0625rem",
    },
    paddingInlineStart: {
      default: "0.2rem",
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "0.375rem",
    },
    paddingInlineEnd: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "0.375rem",
    },
    borderInlineStartWidth: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: 1,
    },
    borderInlineStartStyle: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "solid",
    },
    borderInlineStartColor: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: color.hairline,
    },
    backgroundColor: {
      default: null,
      ":target": `color-mix(in oklch, ${color.signal} 8%, transparent)`,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: {
        default: color.paper,
        ":target": `color-mix(in oklch, ${color.signal} 8%, ${color.paper})`,
      },
    },
  },
  strong: { fontWeight: 600 },
  quote: {
    margin: 0,
    paddingLeft: "1rem",
    borderLeftWidth: 1,
    borderLeftStyle: "solid",
    borderLeftColor: color.ink,
  },
  inlineCode: {
    fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    fontSize: "0.875em",
    overflowWrap: "anywhere",
  },
  // Shiki colours the spans at build time; the frame is ink on paper like a spec table.
  pre: {
    margin: 0,
    paddingBlock: rhythm.three,
    overflowX: "auto",
    boxShadow: `inset 0 1px ${color.ink}, inset 0 -1px ${color.hairline}`,
    fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    fontSize: typography.label,
    lineHeight: rhythm.three,
    tabSize: 2,
  },
  table: {
    borderCollapse: "collapse",
    fontSize: typography.body,
    lineHeight: rhythm.four,
    fontVariantNumeric: "tabular-nums",
  },
  cell: {
    paddingBlock: rhythm.step,
    paddingRight: rhythm.three,
    paddingLeft: 0,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: color.hairline,
    textAlign: "left",
    verticalAlign: "top",
  },
  headCell: {
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: color.ink,
    color: color.ink2,
    fontSize: typography.label,
    fontWeight: 600,
  },
  footnotes: {
    marginTop: { default: rhythm.three, "[data-margin-notes]": 0 },
    fontSize: { default: typography.body, "[data-margin-notes]": typography.label },
    lineHeight: rhythm.four,
    position: { default: null, "[data-margin-notes]": "absolute" },
    insetBlockStart: { default: null, "[data-margin-notes]": 0 },
    insetInlineStart: { default: null, "[data-margin-notes]": `calc(100% + ${rhythm.four})` },
    inlineSize: { default: null, "[data-margin-notes]": "var(--post-footnote-width)" },
  },
});

type Props<Tag extends keyof React.JSX.IntrinsicElements> = Omit<
  ComponentProps<Tag>,
  "className" | "style"
> & { style?: StyleXStyles };

export function ProseParagraph({ style, ...props }: Props<"p">) {
  return <p {...props} {...stylex.props(styles.paragraph, style)} />;
}
function List({
  tag: Tag,
  children,
  style,
  ...props
}: Omit<Props<"ul">, "ref"> & { tag: "ul" | "ol" }) {
  const context = use(ProseContext);
  return (
    <Tag
      {...props}
      {...stylex.props(
        context === "body" && styles.list,
        context === "body" && (Tag === "ul" ? styles.unordered : styles.ordered),
        context === "footnotes" && styles.footnoteList,
        style,
      )}
    >
      <ProseContext value={context === "footnotes" ? "footnotes" : "nested"}>
        {children}
      </ProseContext>
    </Tag>
  );
}
export function ProseUl(props: Omit<Props<"ul">, "ref">) {
  return <List {...props} tag="ul" />;
}
export function ProseOl(props: Omit<Props<"ol">, "ref">) {
  return <List {...props} tag="ol" />;
}
export function ProseLi({ children, style, ...props }: Props<"li">) {
  const footnote = use(ProseContext) === "footnotes";
  return (
    <li {...props} {...stylex.props(styles.item, footnote && styles.footnoteItem, style)}>
      <ProseContext value="nested">{children}</ProseContext>
    </li>
  );
}
export function ProseStrong({ style, ...props }: Props<"strong">) {
  return <strong {...props} {...stylex.props(styles.strong, style)} />;
}
export function ProseBlockquote({ children, style, ...props }: Props<"blockquote">) {
  return (
    <blockquote {...props} {...stylex.props(styles.quote, style)}>
      <ProseContext value="nested">{children}</ProseContext>
    </blockquote>
  );
}
export function ProseCode({ style, ...props }: Props<"code">) {
  const pre = use(ProseContext) === "pre";
  return <code {...props} {...stylex.props(!pre && styles.inlineCode, style)} />;
}
// Shiki supplies its theme as inline styles on the pre and its spans.
export function ProsePre({ children, style, ...props }: ComponentProps<"pre">) {
  return (
    <pre {...props} style={style} {...stylex.props(focus.ring, styles.pre)}>
      <ProseContext value="pre">{children}</ProseContext>
    </pre>
  );
}
export function ProseTable({ style, ...props }: Props<"table">) {
  return <table {...props} {...stylex.props(styles.table, style)} />;
}
export function ProseThead({ children, style, ...props }: Props<"thead">) {
  return (
    <thead {...props} {...stylex.props(style)}>
      <TableHeadContext value={true}>{children}</TableHeadContext>
    </thead>
  );
}
export function ProseTh({ style, ...props }: Props<"th">) {
  const head = use(TableHeadContext);
  return <th {...props} {...stylex.props(styles.cell, head && styles.headCell, style)} />;
}
export function ProseTd({ style, ...props }: Props<"td">) {
  return <td {...props} {...stylex.props(styles.cell, style)} />;
}
export function ProseSup({ style, ...props }: Props<"sup">) {
  return <sup {...props} {...stylex.props(style)} />;
}
export function Footnotes({ children, style, ...props }: Props<"section">) {
  return (
    <section
      {...props}
      data-footnotes=""
      role="doc-endnotes"
      aria-labelledby="footnote-label"
      {...stylex.props(footnotesMarker, styles.footnotes, style)}
    >
      <ProseContext value="footnotes">{children}</ProseContext>
    </section>
  );
}
export function ProseSection({
  "data-footnotes": footnotes,
  ...props
}: Props<"section"> & { "data-footnotes"?: boolean | "" }) {
  if (footnotes !== undefined) return <Footnotes {...props} />;
  const { style, ...sectionProps } = props;
  return <section {...sectionProps} {...stylex.props(style)} />;
}
export function ProseBody({ children }: { children: ReactNode }) {
  return <ProseContext value="body">{children}</ProseContext>;
}
