import { rhythm } from "@hellotimber/ui/tokens/rhythm.stylex";
import { type as typography } from "@hellotimber/ui/tokens/font.stylex";
// The site's contents (website/DESIGN.md "Index"): the index beside the phone on wide screens,
// and the disclosure the running head carries on narrow ones.
import { useMatchRoute } from "@tanstack/react-router";
import * as stylex from "@stylexjs/stylex";
import { inkLabel } from "@hellotimber/ui/layout/InkLabel";
import { RouteLink } from "./Link";
import { focus } from "@hellotimber/ui/tokens/focus";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { media } from "@hellotimber/ui/tokens/rhythm.stylex";
import { contentsDisclosure } from "./contents.stylex";
import { useRef, type KeyboardEvent, type MouseEvent } from "react";
import { SECTIONS } from "../sections/sections";

const styles = stylex.create({
  index: {
    gridArea: "index",
    position: "relative",
    zIndex: 2,
    display: { default: "block", [media.narrow]: "none" },
  },
  // In the running head on narrow screens: the toggle on the right of the name and line.
  menu: {
    display: { default: "none", [media.narrow]: "block" },
    gridColumn: 2,
    gridRow: "1 / span 2",
  },
  // Drops over the page beneath the head.
  menuList: {
    position: "absolute",
    top: "100%",
    left: 0,
    right: 0,
    paddingLeft: "1rem",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: color.ink,
    backgroundColor: color.paper,
    fontSize: "1rem",
  },
  indexRow: {
    boxShadow: `inset 0 -1px ${color.hairline}`,
  },
  row: {
    position: "relative",
  },
  menuRow: {
    boxShadow: { default: `inset 0 -1px ${color.hairline}`, ":last-child": "none" },
  },
  // The section you're on: the signal-colour mark hangs in the margin. It moves when a section is
  // entered, not as the phone's menu scrolls past it.
  marked: {
    "::before": {
      content: '""',
      position: "absolute",
      left: "-1rem",
      top: "50%",
      width: "0.4375rem",
      height: "0.4375rem",
      translate: "0 -50%",
      backgroundColor: color.signal,
    },
  },
  link: {
    display: "grid",
    gridTemplateColumns: "1.75rem 1fr",
    paddingBlock: rhythm.step,
    fontSize: typography.body,
    lineHeight: rhythm.four,
    paddingInline: 0,
    fontWeight: 500,
    textDecorationLine: { default: "none", ":hover": "underline" },
  },
  firstLink: { paddingTop: 0, minBlockSize: rhythm.four },
  firstText: {
    alignSelf: "start",
    textBoxTrim: "trim-start",
    textBoxEdge: "cap alphabetic",
  },
  menuLink: {
    minHeight: rhythm.seven,
    alignItems: "center",
  },
  number: { color: color.ink2, fontWeight: 400, fontVariantNumeric: "tabular-nums" },
  summary: {
    display: "flex",
    minHeight: rhythm.seven,
    alignItems: "center",
    gap: "0.625rem",
    cursor: "pointer",
    listStylePosition: "outside",
    listStyleType: "none",
    "::-webkit-details-marker": { display: "none" },
    "::after": {
      content: '""',
      width: "0.5rem",
      height: "0.5rem",
      marginTop: { default: 0, [stylex.when.ancestor("[open]", contentsDisclosure)]: "0.25rem" },
      marginRight: "0.25rem",
      marginBottom: {
        default: "0.25rem",
        [stylex.when.ancestor("[open]", contentsDisclosure)]: 0,
      },
      marginLeft: 0,
      borderWidth: "0 1px 1px 0",
      borderStyle: "solid",
      borderColor: "currentColor",
      rotate: { default: "45deg", [stylex.when.ancestor("[open]", contentsDisclosure)]: "225deg" },
    },
  },
});

/** The sections, the current route's marked: entering a section moves the mark, not highlighting
 *  it on the phone. */
function SectionLinks({
  inMenu = false,
  onSelect,
}: {
  inMenu?: boolean;
  onSelect?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const matchRoute = useMatchRoute();
  return (
    <ol {...stylex.props(inMenu && styles.menuList)}>
      {SECTIONS.map((section, index) => {
        const current = Boolean(matchRoute({ to: section.route, fuzzy: true }));
        return (
          <li
            key={section.id}
            {...stylex.props(
              styles.row,
              inMenu ? styles.menuRow : styles.indexRow,
              current && styles.marked,
            )}
          >
            <RouteLink
              to={section.route}
              bare
              style={[
                styles.link,
                inMenu && styles.menuLink,
                !inMenu && index === 0 && styles.firstLink,
              ]}
              activeProps={{ "aria-current": "page" }}
              onClick={onSelect}
            >
              <span {...stylex.props(styles.number, !inMenu && index === 0 && styles.firstText)}>
                {index + 1}
              </span>
              <span {...stylex.props(!inMenu && index === 0 && styles.firstText)}>
                {section.label}
              </span>
            </RouteLink>
          </li>
        );
      })}
    </ol>
  );
}

/** The contents as a native disclosure for the running head, shown on narrow screens only. */
export function ContentsMenu() {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);

  function close() {
    if (!disclosure.current?.open) return;
    summary.current?.focus();
    disclosure.current.open = false;
  }

  function handleKey(event: KeyboardEvent<HTMLDetailsElement>) {
    // These keys belong to the disclosure while focus is inside it.
    if (event.key === "Enter" || event.key === "Escape") event.stopPropagation();
    if (event.type === "keydown" && event.key === "Escape" && event.currentTarget.open) {
      event.preventDefault();
      close();
    }
  }

  function select(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      close();
    }
  }

  return (
    <nav aria-label="Contents" {...stylex.props(styles.menu)}>
      <details
        {...stylex.props(contentsDisclosure)}
        ref={disclosure}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }}
        onKeyDownCapture={handleKey}
        onKeyUpCapture={handleKey}
      >
        <summary ref={summary} {...stylex.props(focus.ring, inkLabel, styles.summary)}>
          Contents
        </summary>
        <SectionLinks inMenu onSelect={select} />
      </details>
    </nav>
  );
}

/** The index beside the phone on wide screens. */
export function Contents() {
  return (
    <nav aria-label="Contents" {...stylex.props(styles.index)}>
      <SectionLinks />
    </nav>
  );
}
