import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { color } from "@hellotimber/instrument-ui/tokens.stylex";
import { focus } from "./focus";
import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";

const styles = stylex.create({
  anchor: { minWidth: 0 },
  viewport: {
    overflowX: { default: null, '[data-mode="scroll"]': "auto", '[data-mode="clip"]': "clip" },
    overflowY: { default: null, '[data-mode="clip"]': "clip" },
    overscrollBehaviorX: { default: null, '[data-mode="scroll"]': "contain" },
    scrollbarColor: { default: null, '[data-mode="scroll"]': `${color.hairline} transparent` },
    scrollbarWidth: {
      default: null,
      ':is([data-mode="scroll"])': { default: "thin", ":is([data-scrollbar])": "none" },
    },
    scrollSnapType: { default: null, "[data-scrolling-bar]": "none" },
    "::-webkit-scrollbar": {
      display: {
        default: null,
        "@supports not (scrollbar-width: none)": { "[data-scrollbar]": "none" },
      },
    },
  },
  insets: (left: number, right: number, scroll: boolean) => ({
    marginInline: `${-left}px ${-right}px`,
    paddingInline: `${left}px ${right}px`,
    scrollPaddingInline: scroll ? `${left}px ${right}px` : undefined,
  }),
  scrollbar: {
    overflowX: "auto",
    overscrollBehaviorX: "contain",
    scrollbarColor: `${color.hairline} transparent`,
    scrollbarWidth: "thin",
    minHeight: "0.75rem",
    overflowY: "hidden",
  },
  range: { width: "calc(100% + var(--scroll-range, 0px))" },
});

export interface ViewportInsets {
  left: number;
  right: number;
}

type FullWidthViewportProps = {
  style?: StyleXStyles;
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
  const viewportElement = useRef<HTMLDivElement>(null);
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
    const viewport = viewportElement.current;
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
    viewport.setAttribute("data-scrollbar", "");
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
      viewport.removeAttribute("data-scrollbar");
      bar.hidden = true;
    };
  }, [scroll]);

  return (
    <div {...stylex.props(styles.anchor)} data-post-viewport="" ref={anchorRef}>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the scroll mode supports arrow keys */}
      <div
        data-mode={props.mode}
        ref={(element) => {
          viewportElement.current = element;
          if (scroll) {
            if (typeof props.viewportRef === "function") props.viewportRef(element);
            else if (props.viewportRef) props.viewportRef.current = element;
          }
        }}
        role={scroll ? "group" : undefined}
        aria-label={scroll ? props.label : undefined}
        tabIndex={scroll ? 0 : undefined}
        {...stylex.props(
          scroll && focus.ring,
          styles.viewport,
          styles.insets(insets.left, insets.right, scroll),
          props.style,
        )}
      >
        {props.children}
      </div>
      {scroll && (
        <div
          {...stylex.props(styles.scrollbar)}
          ref={scrollbarRef}
          tabIndex={-1}
          aria-hidden
          hidden
        >
          <div {...stylex.props(styles.range)} />
        </div>
      )}
    </div>
  );
}
