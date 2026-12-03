import {
  Children,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { FullWidthViewport, type ViewportInsets } from "./FullWidthViewport";
import { Figure } from "./Figure";

interface GalleryItemProps {
  /** Under the item, in the label's grey. */
  description?: ReactNode;
  /** What the pager and assistive technology call it: the description, when that's plain text. */
  label?: string;
  children: ReactNode;
}

/** One panel of a `Gallery`: its content, with its description under it. */
export function GalleryItem({ description, children }: GalleryItemProps) {
  return (
    <>
      {children}
      {description === undefined ? null : <p className="fig-gallery__description">{description}</p>}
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

  const gallery = (
    <div className="fig-gallery">
      <FullWidthViewport
        className="fig-gallery__track"
        mode="scroll"
        label={label}
        viewportRef={trackRef}
        onInsetsChange={setInsets}
      >
        {items.map((item, index) => (
          <div
            // oxlint-disable-next-line react/no-array-index-key -- items are fixed, in order
            key={index}
            className="fig-gallery__slide"
            data-post-content
            style={slideWidth === undefined ? undefined : { width: slideWidth }}
            role="group"
            aria-label={`${index + 1} of ${items.length}: ${nameOf(item.props, index)}`}
          >
            {item}
          </div>
        ))}
      </FullWidthViewport>
      <div className="fig-gallery__pager">
        {items.map((item, index) => (
          <button
            // oxlint-disable-next-line react/no-array-index-key -- items are fixed, in order
            key={index}
            type="button"
            className="fig-gallery__page"
            aria-label={`Show ${nameOf(item.props, index)}`}
            aria-current={index === current ? "true" : undefined}
            onClick={() => goTo(index)}
          />
        ))}
      </div>
    </div>
  );

  return figureCaption === undefined ? (
    gallery
  ) : (
    <Figure kind="gallery" caption={figureCaption}>
      {gallery}
    </Figure>
  );
}
