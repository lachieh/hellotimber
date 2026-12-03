import { useEffect, type RefObject } from "react";

const DESKTOP = "(min-width: 900px)";
const CONTENT = "[data-post-content]";
const VIEWPORT = "[data-post-viewport]";

type Bounds = Pick<DOMRectReadOnly, "left" | "top" | "right" | "bottom">;

function intersect(a: Bounds, b: Bounds): Bounds | null {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const right = Math.min(a.right, b.right);
  const bottom = Math.min(a.bottom, b.bottom);
  return right > left && bottom > top ? { left, top, right, bottom } : null;
}

function scrollViewport(element: Element): Bounds {
  const rect = element.getBoundingClientRect();
  const left = rect.left + element.clientLeft;
  const top = rect.top + element.clientTop;
  return { left, top, right: left + element.clientWidth, bottom: top + element.clientHeight };
}

export function usePostSideOverlap(
  sideRef: RefObject<HTMLElement | null>,
  sideContentRef: RefObject<HTMLDivElement | null>,
  articleRef: RefObject<HTMLElement | null>,
  slug: string,
) {
  useEffect(() => {
    const side = sideRef.current;
    const article = articleRef.current;
    const sidebar = sideContentRef.current;
    if (side === null || article === null || !sidebar) return;

    const desktop = matchMedia(DESKTOP);
    const sideItems = side.querySelectorAll("[data-post-side-item], dl");
    const contentsScroll = side.querySelector("[data-post-contents-scroll]");
    const contentsItems = side.querySelectorAll("[data-post-contents-extent]");
    const targets = new Set<Element>();
    const onScreen = new Set<Element>();
    let frame = 0;
    let overlapping = false;

    const measure = () => {
      frame = 0;
      const page = document.documentElement;
      const windowBounds = { left: 0, top: 0, right: page.clientWidth, bottom: page.clientHeight };
      const sideBounds: Bounds[] = [...sideItems].map((item) => item.getBoundingClientRect());
      if (contentsScroll) {
        const viewport = scrollViewport(contentsScroll);
        for (const item of contentsItems) {
          const visible = intersect(item.getBoundingClientRect(), viewport);
          if (visible) sideBounds.push(visible);
        }
      }

      // Leave a slightly larger gap on the way out so subpixel movement can't toggle the fade.
      const margin = overlapping ? 16 : 8;
      const nearby = sideBounds.flatMap((bounds) => {
        const visible = intersect(bounds, windowBounds);
        return visible
          ? [
              {
                left: visible.left - margin,
                top: visible.top - margin,
                right: visible.right + margin,
                bottom: visible.bottom + margin,
              },
            ]
          : [];
      });

      const nearSidebar = (bounds: Bounds) => nearby.some((side) => intersect(bounds, side));
      const clips = new Map<Element, Bounds | null>();
      const clipBounds = (element: Element) => {
        if (clips.has(element)) return clips.get(element) ?? null;
        const { overflowX, overflowY } = getComputedStyle(element);
        if (overflowX === "visible" && overflowY === "visible") {
          clips.set(element, null);
          return null;
        }
        const bounds = scrollViewport(element);
        const clip = {
          left: overflowX === "visible" ? windowBounds.left : bounds.left,
          right: overflowX === "visible" ? windowBounds.right : bounds.right,
          top: overflowY === "visible" ? windowBounds.top : bounds.top,
          bottom: overflowY === "visible" ? windowBounds.bottom : bounds.bottom,
        };
        clips.set(element, clip);
        return clip;
      };

      const nearSide = (item: Element) => {
        let visible = intersect(item.getBoundingClientRect(), windowBounds);
        if (!visible || !nearSidebar(visible)) return false;
        for (let parent = item.parentElement; parent; parent = parent.parentElement) {
          const clip = clipBounds(parent);
          if (clip) {
            visible = intersect(visible, clip);
            if (!visible || !nearSidebar(visible)) return false;
          }
          if (parent === article) break;
        }
        return item.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;
      };

      const next = [...onScreen].some(nearSide);
      if (next !== overlapping) {
        overlapping = next;
        side.toggleAttribute("data-content-overlap", next);
      }
    };

    const schedule = () => {
      if (desktop.matches && (onScreen.size > 0 || overlapping) && frame === 0) {
        frame = requestAnimationFrame(measure);
      }
    };

    // Browser intersections shortlist what is on screen, including inside overflowing ancestors.
    // Read current bounds on scroll because an item can reach the sidebar while still on screen.
    const visibility = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!targets.has(entry.target)) continue;
        if (entry.isIntersecting) onScreen.add(entry.target);
        else onScreen.delete(entry.target);
      }
      schedule();
    });

    const refresh = () => {
      const next = new Set<Element>();
      if (desktop.matches) {
        for (const item of article.querySelectorAll(
          `:scope > :not([data-post-body]), :scope > [data-post-body] > *, ${CONTENT}`,
        )) {
          // A viewport contributes its painted items. Its track, padding and scrollbars have no
          // bearing on the sidebar.
          if (item.matches(CONTENT) || !item.closest(VIEWPORT)) next.add(item);
        }
      }
      for (const item of targets) {
        if (next.has(item)) continue;
        visibility.unobserve(item);
        targets.delete(item);
        onScreen.delete(item);
      }
      for (const item of next) {
        if (targets.has(item)) continue;
        targets.add(item);
        visibility.observe(item);
      }
      if (desktop.matches) {
        schedule();
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
        overlapping = false;
        side.removeAttribute("data-content-overlap");
      }
    };

    const sizes = new ResizeObserver(schedule);
    sizes.observe(sidebar);
    sizes.observe(article);

    const children = new MutationObserver((mutations) => {
      if (
        mutations.some(
          ({ type, target, addedNodes, removedNodes }) =>
            type === "attributes" ||
            target === article ||
            (target instanceof Element && target.matches("[data-post-body]")) ||
            [...addedNodes, ...removedNodes].some(
              (node) =>
                node instanceof Element &&
                (node.matches(CONTENT) || node.querySelector(CONTENT) !== null),
            ),
        )
      ) {
        refresh();
      }
    });
    children.observe(article, {
      childList: true,
      subtree: true,
      attributeFilter: ["data-post-content"],
    });

    refresh();
    desktop.addEventListener("change", refresh);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    article.addEventListener("scroll", schedule, { capture: true, passive: true });
    contentsScroll?.addEventListener("scroll", schedule, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      children.disconnect();
      visibility.disconnect();
      sizes.disconnect();
      desktop.removeEventListener("change", refresh);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
      article.removeEventListener("scroll", schedule, true);
      contentsScroll?.removeEventListener("scroll", schedule);
      side.removeAttribute("data-content-overlap");
    };
  }, [sideRef, sideContentRef, articleRef, slug]);
}
