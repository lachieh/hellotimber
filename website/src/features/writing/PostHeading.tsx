import { rhythm } from "@hellotimber/ui/tokens/rhythm.stylex";
import { type as typography } from "@hellotimber/ui/tokens/font.stylex";
import { Link2 } from "lucide-react";
import type { ComponentProps } from "react";
import * as stylex from "@stylexjs/stylex";
import { use } from "react";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { ease } from "@hellotimber/ui/tokens/rhythm.stylex";
import { TextLink } from "../../components/Link";
import { ProseContext } from "@hellotimber/ui/layout/Prose";
import { headingMarker, footnotesMarker } from "@hellotimber/ui/layout/Reading.stylex";

const styles = stylex.create({
  h2: {
    marginTop: rhythm.six,
    paddingTop: rhythm.two,
    boxShadow: `inset 0 1px ${color.ink}`,
    fontSize: typography.heading,
    fontWeight: 600,
    lineHeight: rhythm.five,
    letterSpacing: "-0.015em",
    textWrap: "balance",
    scrollMarginTop: "1.5rem",
  },
  h3: {
    marginTop: rhythm.three,
    fontSize: typography.reading,
    fontWeight: 600,
    lineHeight: rhythm.four,
    scrollMarginTop: "1.5rem",
  },
  footnoteLabel: {
    marginTop: 0,
    marginBottom: {
      default: "0.75rem",
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: 0,
    },
    fontSize: typography.body,
    lineHeight: rhythm.four,
    letterSpacing: "normal",
    boxShadow: "none",
    position: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "absolute",
    },
    top: { default: null, [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: 0 },
    left: { default: null, [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: 0 },
    right: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "auto",
    },
    bottom: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "auto",
    },
    inlineSize: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: 1,
    },
    blockSize: { default: null, [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: 1 },
    paddingTop: {
      default: rhythm.two,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: 0,
    },
    paddingRight: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: 0,
    },
    paddingBottom: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: 0,
    },
    paddingLeft: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: 0,
    },
    overflow: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "hidden",
    },
    clipPath: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "inset(50%)",
    },
    whiteSpace: {
      default: null,
      [stylex.when.ancestor("[data-margin-notes]", footnotesMarker)]: "nowrap",
    },
  },
  // Keep the mark after the text: the details column's paper covers the margin.
  anchor: {
    display: "inline-grid",
    placeItems: "center",
    width: "1.5rem",
    height: "1.5rem",
    marginLeft: "0.25rem",
    verticalAlign: "middle",
    color: {
      default: color.ink,
      ":hover": color.ink,
      [stylex.when.ancestor(":target", headingMarker)]: color.ink,
    },
    opacity: {
      default: 0,
      [stylex.when.ancestor(":hover", headingMarker)]: 1,
      [stylex.when.ancestor(":target", headingMarker)]: 1,
      ":focus-visible": 1,
      "@media (hover: none)": 0.5,
    },
    transitionProperty: "text-decoration-color",
    transitionDuration: "150ms",
    transitionTimingFunction: ease.out,
  },
});

/** The heading's text, for the anchor's accessible name. */
function textOf(node: ComponentProps<"h2">["children"]): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node !== null && typeof node === "object" && "props" in node) {
    return textOf((node.props as { children?: ComponentProps<"h2">["children"] }).children);
  }
  return "";
}

/**
 * A post's `##` or `###` with a link to itself (its id comes from remark-heading-ids): a link
 * mark after its text, shown on hover, on keyboard focus and while the heading is the page's
 * target, so a section can be linked to.
 */
function heading(Tag: "h2" | "h3") {
  return function PostHeading({ id, children, ...props }: ComponentProps<"h2">) {
    const footnotes = use(ProseContext) === "footnotes";
    const headingProps = stylex.props(
      headingMarker,
      Tag === "h2" ? styles.h2 : styles.h3,
      footnotes && styles.footnoteLabel,
    );
    if (id === undefined)
      return (
        <Tag id={id} {...props} {...headingProps}>
          {children}
        </Tag>
      );
    return (
      <Tag id={id} {...props} {...headingProps}>
        {children}
        <TextLink
          style={styles.anchor}
          href={`#${id}`}
          aria-label={`Link to this section: ${textOf(children)}`}
        >
          <Link2 size={16} strokeWidth={1.75} aria-hidden="true" />
        </TextLink>
      </Tag>
    );
  };
}

export const PostH2 = heading("h2");
export const PostH3 = heading("h3");
