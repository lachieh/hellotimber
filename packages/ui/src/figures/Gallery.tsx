import * as stylex from "@stylexjs/stylex";
import { rhythm } from "../tokens/rhythm.stylex";
import { type as typography } from "../tokens/font.stylex";
import { color } from "../tokens/color.stylex";
import { ease, media } from "../tokens/rhythm.stylex";
import { focus } from "../tokens/focus";
import {
  Children,
  createContext,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { FullWidthViewport, type ViewportInsets } from "../layout/FullWidthViewport";
import { Figure, flushFigureBody } from "./Figure";

export const GallerySlideContext = createContext(false);

const styles = stylex.create({
  gallery: { display: "grid", containerType: "inline-size" },
  track: {
    display: "grid",
    gridAutoFlow: "column",
    gridAutoColumns: "max-content",
    gap: "1rem",
    scrollSnapType: { default: "x mandatory", ":is([data-scrolling-bar])": "none" },
    scrollBehavior: { default: "smooth", [media.reducedMotion]: "auto" },
    paddingBottom: rhythm.step,
  },
  slide: {
    alignSelf: "start",
    minWidth: 0,
    maxWidth: "85cqi",
    scrollSnapAlign: { default: "start", ":last-child": "end" },
  },
  slideWidth: (width: string) => ({ width }),
  description: {
    contain: "inline-size",
    margin: 0,
    marginTop: rhythm.two,
    color: color.ink2,
    fontSize: typography.body,
    lineHeight: rhythm.four,
  },
  descriptionAbove: { marginTop: 0, marginBottom: rhythm.two },
  pager: { display: "flex", justifyContent: "center" },
  page: {
    display: "grid",
    placeItems: "center",
    width: "2.75rem",
    height: rhythm.eight,
    padding: 0,
    borderWidth: 0,
    borderStyle: "none",
    backgroundPosition: "0px 0px",
    backgroundColor: "transparent",
    cursor: "pointer",
    "::before": {
      content: '""',
      width: "1rem",
      height: 2,
      backgroundColor: { default: color.hairline, ":hover": color.ink2 },
      transitionProperty: { default: "width, background-color", [media.reducedMotion]: "none" },
      transitionDuration: { default: "160ms", [media.reducedMotion]: "0s" },
      transitionTimingFunction: { default: ease.out, [media.reducedMotion]: "ease" },
    },
  },
  current: {
    "::before": { width: "1.75rem", backgroundColor: { default: color.ink, ":hover": color.ink } },
  },
});

interface GalleryItemProps {
  /** Under the item (or over it), in the label's grey. */
  description?: ReactNode;
  /** Where the description sits: under the item by default. */
  descriptionPlacement?: "above" | "below";
  /** What the pager and assistive technology call it: the description, when that's plain text. */
  label?: string;
  children: ReactNode;
}

/** One panel of a `Gallery`: its content, with its description under or over it. */
export function GalleryItem({
  description,
  descriptionPlacement = "below",
  children,
}: GalleryItemProps) {
  if (description === undefined) return children;
  const above = descriptionPlacement === "above";
  const text = (
    <p {...stylex.props(styles.description, above && styles.descriptionAbove)}>{description}</p>
  );
  return (
    <>
      {above && text}
      {children}
      {!above && text}
    </>
  );
}

export function GalleryCaption({ children }: { children: ReactNode }) {
  return children;
}

const nameOf = ({ label, description }: GalleryItemProps, index: number) =>
  label ?? (typeof description === "string" ? description : `Item ${index + 1}`);

/**
 * `GalleryItem`s in a track that scrolls sideways and snaps an item at a time (the next one
 * peeking in), bleeding out to the window's edges, with an indicator per item under it: the one in
 * view a longer ink rule. Swipe, scroll or the indicators move it.
 *
 * With a caption it's a numbered figure of its own; without, just the track, for a figure that
 * frames it with more (`ManualVsGolden`).
 */
export function Gallery({
  caption,
  label,
  slideWidth,
  restart,
  children,
}: {
  caption?: ReactNode;
  /** What the track holds, for assistive technology. */
  label?: string;
  /** How wide an item is, for content with no size of its own (a canvas); else its content's. */
  slideWidth?: string;
  /** Scroll back to the first item whenever this changes. */
  restart?: string;
  children: ReactNode;
}) {
  const elements = Children.toArray(children).filter(isValidElement);
  const captionElement = elements.find((child) => child.type === GalleryCaption);
  const items = elements.filter(
    (child): child is ReactElement<GalleryItemProps> => child.type !== GalleryCaption,
  );
  const figureCaption = caption ?? captionElement;
  const body = (
    <GalleryBody items={items} label={label} slideWidth={slideWidth} restart={restart} />
  );
  return figureCaption === undefined ? (
    body
  ) : (
    <Figure caption={figureCaption} bodyStyle={flushFigureBody}>
      {body}
    </Figure>
  );
}

function GalleryBody({
  items,
  label,
  slideWidth,
  restart,
}: {
  items: ReactElement<GalleryItemProps>[];
  label?: string;
  slideWidth?: string;
  restart?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [insets, setInsets] = useState<ViewportInsets>({ left: 0, right: 0 });

  // The item in view: whichever is most inside the track.
  useEffect(() => {
    const track = trackRef.current;
    if (track === null) return;
    const seen = new Map<Element, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) seen.set(entry.target, entry.intersectionRatio);
        const slides = [...track.children];
        let best = 0;
        slides.forEach((slide, index) => {
          if ((seen.get(slide) ?? 0) > (seen.get(slides[best]!) ?? 0)) best = index;
        });
        setCurrent(best);
      },
      // Only the post's measure counts as in view, not the bleed either side of it.
      {
        root: track,
        rootMargin: `0px ${-insets.right}px 0px ${-insets.left}px`,
        threshold: [0.25, 0.5, 0.75, 1],
      },
    );
    for (const slide of track.children) observer.observe(slide);
    return () => observer.disconnect();
  }, [insets, items.length]);

  useEffect(() => {
    trackRef.current?.scrollTo({ left: 0 });
  }, [restart]);

  const goTo = (index: number) => {
    const track = trackRef.current;
    const slide = track?.children[index];
    if (!(slide instanceof HTMLElement) || track === null) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({
      left:
        track.scrollLeft +
        slide.getBoundingClientRect().left -
        track.getBoundingClientRect().left -
        track.clientLeft -
        insets.left,
      behavior: still ? "auto" : "smooth",
    });
  };

  return (
    <div {...stylex.props(styles.gallery)}>
      <FullWidthViewport
        style={styles.track}
        mode="scroll"
        label={label}
        viewportRef={trackRef}
        onInsetsChange={setInsets}
      >
        {items.map((item, index) => (
          <div
            // oxlint-disable-next-line react/no-array-index-key -- items are fixed, in order
            key={index}
            data-post-content
            {...stylex.props(
              styles.slide,
              slideWidth !== undefined && styles.slideWidth(slideWidth),
            )}
            role="group"
            aria-label={`${index + 1} of ${items.length}: ${nameOf(item.props, index)}`}
          >
            <GallerySlideContext value={true}>{item}</GallerySlideContext>
          </div>
        ))}
      </FullWidthViewport>
      <div {...stylex.props(styles.pager)}>
        {items.map((item, index) => (
          <button
            // oxlint-disable-next-line react/no-array-index-key -- items are fixed, in order
            key={index}
            type="button"
            {...stylex.props(focus.ring, styles.page, index === current && styles.current)}
            aria-label={`Show ${nameOf(item.props, index)}`}
            aria-current={index === current ? "true" : undefined}
            onClick={() => goTo(index)}
          />
        ))}
      </div>
    </div>
  );
}
