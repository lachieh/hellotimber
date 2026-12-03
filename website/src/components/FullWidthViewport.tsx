import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";

export interface ViewportInsets {
  left: number;
  right: number;
}

type FullWidthViewportProps = {
  className?: string;
  children: ReactNode;
} & (
  | {
      mode: "scroll";
      label?: string;
      viewportRef?: Ref<HTMLDivElement>;
      onInsetsChange?: (insets: ViewportInsets) => void;
    }
  | { mode: "clip" }
);

/**
 * Extends to the window edges and aligns the content's starting position to its parent.
 * Put `data-post-content` on the visible items inside, such as images or labels, so the
 * sidebar can respond to their positions as the content moves.
 */
export function FullWidthViewport(props: FullWidthViewportProps) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const scrollbarRef = useRef<HTMLDivElement>(null);
  const [insets, setInsets] = useState<ViewportInsets>({ left: 0, right: 0 });
  const scroll = props.mode === "scroll";
  const onInsetsChange = scroll ? props.onInsetsChange : undefined;

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (anchor === null) return;
    const measure = () => {
      const { left, right } = anchor.getBoundingClientRect();
      const next = {
        left: Math.max(0, Math.round(left)),
        right: Math.max(0, Math.round(document.documentElement.clientWidth - right)),
      };
      setInsets((current) =>
        current.left === next.left && current.right === next.right ? current : next,
      );
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(anchor);
    sizes.observe(document.documentElement);
    return () => sizes.disconnect();
  }, []);

  useLayoutEffect(() => onInsetsChange?.(insets), [insets, onInsetsChange]);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const bar = scrollbarRef.current;
    const viewport = anchor?.querySelector<HTMLDivElement>(":scope > .post-viewport");
    if (!anchor || !bar || !viewport) return;

    let mirroredOffset = 0;
    let scrollingBar = false;
    let heldPointer: number | undefined;
    let endTimer: number | undefined;
    const supportsScrollEnd = "onscrollend" in bar;

    const mirrorViewport = () => {
      bar.scrollLeft = viewport.scrollLeft;
      mirroredOffset = bar.scrollLeft;
    };

    const focusViewport = () => viewport.focus({ preventScroll: true });

    const onViewportScroll = () => {
      // The bar may already have moved before its scroll event is delivered.
      if (!scrollingBar && bar.scrollLeft === mirroredOffset) mirrorViewport();
    };

    const finishBarScroll = () => {
      if (!scrollingBar || heldPointer !== undefined) return;
      scrollingBar = false;
      viewport.removeAttribute("data-scrolling-bar");
      // Chromium can skip a smooth scroll to the current offset without resolving snap.
      viewport.scrollTo({ left: bar.scrollLeft, behavior: "instant" });
      mirrorViewport();
    };

    const holdBar = (event: PointerEvent) => {
      // Firefox can fire scrollend during a native thumb drag.
      if (event.button === 0 && event.pointerType !== "touch") heldPointer = event.pointerId;
    };

    const releaseBar = () => {
      heldPointer = undefined;
      finishBarScroll();
    };

    const releasePointer = (event: PointerEvent) => {
      if (event.pointerId === heldPointer) releaseBar();
    };

    const onBarScroll = () => {
      if (!scrollingBar && bar.scrollLeft === mirroredOffset) return;
      scrollingBar = true;
      // Let the thumb move continuously, then let the viewport snap when the gesture ends.
      viewport.setAttribute("data-scrolling-bar", "");
      viewport.scrollTo({ left: bar.scrollLeft, behavior: "instant" });
      if (!supportsScrollEnd) {
        window.clearTimeout(endTimer);
        endTimer = window.setTimeout(finishBarScroll, 150);
      }
    };

    const measure = () => {
      const range = viewport.scrollWidth - viewport.clientWidth;
      bar.style.setProperty("--scroll-range", `${range}px`);
      bar.hidden = range <= 0;
      if (bar.hidden) releaseBar();
      if (!scrollingBar) mirrorViewport();
    };

    const sizes = new ResizeObserver(measure);
    const observeContent = () => {
      sizes.disconnect();
      sizes.observe(viewport);
      for (const child of viewport.children) sizes.observe(child);
      measure();
    };
    const children = new MutationObserver(observeContent);
    children.observe(viewport, { childList: true });

    viewport.addEventListener("scroll", onViewportScroll, { passive: true });
    bar.addEventListener("scroll", onBarScroll, { passive: true });
    bar.addEventListener("scrollend", finishBarScroll);
    bar.addEventListener("pointerdown", holdBar);
    bar.addEventListener("focus", focusViewport);
    window.addEventListener("pointerup", releasePointer, true);
    window.addEventListener("pointercancel", releasePointer, true);
    window.addEventListener("blur", releaseBar);
    anchor.setAttribute("data-scrollbar", "");
    observeContent();

    return () => {
      window.clearTimeout(endTimer);
      sizes.disconnect();
      children.disconnect();
      viewport.removeEventListener("scroll", onViewportScroll);
      bar.removeEventListener("scroll", onBarScroll);
      bar.removeEventListener("scrollend", finishBarScroll);
      bar.removeEventListener("pointerdown", holdBar);
      bar.removeEventListener("focus", focusViewport);
      window.removeEventListener("pointerup", releasePointer, true);
      window.removeEventListener("pointercancel", releasePointer, true);
      window.removeEventListener("blur", releaseBar);
      viewport.removeAttribute("data-scrolling-bar");
      anchor.removeAttribute("data-scrollbar");
      bar.hidden = true;
    };
  }, [scroll]);

  const paddingInline = `${insets.left}px ${insets.right}px`;
  return (
    <div className="post-viewport-anchor" data-post-viewport="" ref={anchorRef}>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the scroll mode supports arrow keys */}
      <div
        className={props.className ? `post-viewport ${props.className}` : "post-viewport"}
        data-mode={props.mode}
        ref={scroll ? props.viewportRef : undefined}
        role={scroll ? "group" : undefined}
        aria-label={scroll ? props.label : undefined}
        tabIndex={scroll ? 0 : undefined}
        style={{
          marginInline: `${-insets.left}px ${-insets.right}px`,
          paddingInline,
          scrollPaddingInline: scroll ? paddingInline : undefined,
        }}
      >
        {props.children}
      </div>
      {scroll && (
        <div
          className="post-viewport-scrollbar"
          ref={scrollbarRef}
          tabIndex={-1}
          aria-hidden
          hidden
        >
          <div />
        </div>
      )}
    </div>
  );
}
