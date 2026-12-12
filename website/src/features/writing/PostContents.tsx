import { rhythm } from "@hellotimber/ui/tokens/rhythm.stylex";
import { type as typography } from "@hellotimber/ui/tokens/font.stylex";
import * as stylex from "@stylexjs/stylex";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { ease, media } from "@hellotimber/ui/tokens/rhythm.stylex";
import { focus } from "@hellotimber/ui/tokens/focus";
import { sideMarker } from "@hellotimber/ui/layout/Reading.stylex";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import type { PostHeading } from "./frontmatter";

const styles = stylex.create({
  contents: {
    display: { default: "grid", [media.narrow]: "none" },
    gridTemplateRows: "auto minmax(0, 1fr)",
    gap: rhythm.step,
    minHeight: 0,
  },
  label: {
    justifySelf: "start",
    color: color.ink,
    fontSize: typography.label,
    fontWeight: 600,
    lineHeight: rhythm.three,
  },
  body: {
    display: "grid",
    minHeight: 0,
  },
  scroll: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "1px minmax(0, 1fr)",
    // One row as tall as the list, so the rail ends where the list does.
    alignContent: "start",
    alignItems: "stretch",
    rowGap: 0,
    columnGap: "0.75rem",
    minHeight: 0,
    overflowY: "auto",
    // Leave room for the link's focus ring inside the scrolling column.
    marginBlock: 0,
    marginInline: "-0.375rem",
    paddingBlock: rhythm.step,
    paddingInline: "0.375rem",
    scrollbarColor: `${color.hairline} transparent`,
    scrollbarWidth: "thin",
    pointerEvents: {
      default: null,
      [media.wide]: {
        default: "auto",
        [stylex.when.ancestor(":is([data-content-overlap]):not(:has(:focus-visible))", sideMarker)]:
          "none",
      },
    },
  },
  rail: { position: "relative", overflow: "hidden", backgroundColor: color.hairline },
  read: (fill: number) => ({
    position: "absolute",
    inset: 0,
    backgroundColor: color.ink,
    transformOrigin: "top",
    transform: `scaleY(${fill})`,
  }),
  list: {
    display: "grid",
    alignContent: "start",
    gap: rhythm.step,
    margin: 0,
    padding: 0,
    listStyleType: "none",
  },
  nested: { paddingLeft: "0.75rem" },
  link: {
    display: "block",
    color: { default: color.ink2, ":hover": color.ink },
    lineHeight: rhythm.three,
    textDecorationLine: { default: "none", ":hover": "underline" },
    textDecorationColor: {
      default: null,
      ":hover": `color-mix(in oklch, ${color.ink} 35%, transparent)`,
    },
    textDecorationThickness: { default: null, ":hover": "1px" },
    textUnderlineOffset: { default: null, ":hover": "0.22em" },
    transitionProperty: "text-decoration-color",
    transitionDuration: "150ms",
    transitionTimingFunction: ease.out,
    outlineOffset: { default: null, ":focus-visible": 2 },
  },
  current: { color: color.ink },
});

/** How far down the window counts as "reading here". */
const EYE_LINE = 0.3;
/** Scrolling this far from where a contents link landed hands the marker back to the scroll. */
const LET_GO_PX = 48;

/**
 * Where reading is: the current heading, and how far the rail fills (0–1 of the list), down
 * through the current row in proportion to how much of its section is read, so the rail's edge
 * always sits on the marked row.
 *
 * The current heading is the last one above the eye line; at the end of the page, the last one on
 * screen (the closing sections can't reach the line). A contents link's heading stays marked
 * until the reader scrolls away from where it landed (a short section's next heading may already
 * be past the line).
 */
function useReading(headings: readonly PostHeading[], listRef: RefObject<HTMLOListElement | null>) {
  const [current, setCurrent] = useState<string | null>(null);
  const [fill, setFill] = useState(0);
  const pinned = useRef<{ id: string; y: number | null } | null>(null);

  useEffect(() => {
    let frame = 0;
    const tops = () =>
      headings.map((heading) => document.getElementById(heading.id)?.getBoundingClientRect().top);

    const measure = () => {
      frame = 0;
      const line = innerHeight * EYE_LINE;
      const at = tops();
      const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;

      let index = -1;
      at.forEach((top, i) => {
        if (top !== undefined && top <= (atEnd ? innerHeight - 1 : line)) index = i;
      });

      const pin = pinned.current;
      if (pin !== null) {
        if (pin.y === null) pin.y = scrollY;
        if (Math.abs(scrollY - pin.y) < LET_GO_PX) {
          index = headings.findIndex((heading) => heading.id === pin.id);
        } else {
          pinned.current = null;
        }
      }
      setCurrent(index === -1 ? null : headings[index]!.id);

      // The rail: to the top of the current row, then down it by how much of its section is read.
      const list = listRef.current;
      if (list === null) return;
      const rows = [...list.children] as HTMLElement[];
      if (index === -1 || rows.length === 0) {
        setFill(0);
        return;
      }
      if (atEnd && pinned.current === null) {
        setFill(1);
        return;
      }
      const row = rows[index]!;
      const start = at[index] ?? 0;
      const end = at[index + 1] ?? document.documentElement.scrollHeight - scrollY;
      const through = Math.min(1, Math.max(0, (line - start) / Math.max(1, end - start)));
      const height = list.scrollHeight;
      setFill(Math.min(1, (row.offsetTop - list.offsetTop + through * row.offsetHeight) / height));
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };
    const onHash = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (headings.some((heading) => heading.id === id)) pinned.current = { id, y: null };
      schedule();
    };

    if (location.hash !== "") onHash();
    measure();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    addEventListener("hashchange", onHash);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
      removeEventListener("hashchange", onHash);
    };
  }, [headings, listRef]);

  return {
    current,
    fill,
    /** A contents link was followed: its heading is the marked one. */
    choose: (id: string) => {
      pinned.current = { id, y: null };
    },
  };
}

/**
 * The post's headings as links, in the details column: set like the index (an ink label, an ink
 * rule, plain links underlined on hover), the section being read in ink at 650, and a rail beside
 * them that fills in ink down to it. Server-rendered, so the links work without JavaScript; the
 * reading marks need it. The list scrolls inside the column when it's taller than the window.
 */
export function PostContents({ headings }: { headings: readonly PostHeading[] }) {
  const labelId = useId();
  const listRef = useRef<HTMLOListElement>(null);
  const { current, fill, choose } = useReading(headings, listRef);

  // Keep the marked row in sight when the list scrolls.
  useEffect(() => {
    if (current === null) return;
    listRef.current
      ?.querySelector(`a[href="#${CSS.escape(current)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [current]);

  if (headings.length === 0) return null;
  return (
    <nav {...stylex.props(styles.contents)} aria-labelledby={labelId}>
      <h2 data-post-side-item="" {...stylex.props(styles.label)} id={labelId}>
        On this page
      </h2>
      <div {...stylex.props(styles.body)}>
        <div data-post-contents-scroll="" {...stylex.props(styles.scroll)}>
          <div data-post-contents-extent="" {...stylex.props(styles.rail)} aria-hidden="true">
            <span {...stylex.props(styles.read(fill))} />
          </div>
          <ol data-post-contents-extent="" {...stylex.props(styles.list)} ref={listRef}>
            {headings.map((heading) => (
              <li key={heading.id} {...stylex.props(heading.level === 3 && styles.nested)}>
                <a
                  href={`#${heading.id}`}
                  aria-current={heading.id === current ? "location" : undefined}
                  onClick={() => choose(heading.id)}
                  {...stylex.props(
                    focus.ring,
                    styles.link,
                    heading.id === current && styles.current,
                  )}
                >
                  {heading.text}
                </a>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </nav>
  );
}
