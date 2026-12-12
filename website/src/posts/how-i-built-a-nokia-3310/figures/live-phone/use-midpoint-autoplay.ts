import { useEffect, useEffectEvent, useRef } from "react";

/** Starts once when the LCD reaches the viewport midpoint, unless the reader takes control. */
export function useMidpointAutoplay(onPlay: () => void, enabled = true) {
  const lcdRef = useRef<HTMLDivElement>(null);
  const consumed = useRef(false);
  const play = useEffectEvent(onPlay);

  useEffect(() => {
    const lcd = lcdRef.current;
    if (!enabled || lcd === null || typeof IntersectionObserver === "undefined") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;

    let observer: IntersectionObserver | undefined;
    const observeMidpoint = () => {
      observer?.disconnect();
      if (consumed.current) return;
      // IntersectionObserver resolves percentage margins against the root's width.
      const inset = -document.documentElement.clientHeight / 2;
      const midpoint = new IntersectionObserver(
        (entries) => {
          if (consumed.current || motion.matches) return;
          if (!entries.some((entry) => entry.isIntersecting)) return;
          consumed.current = true;
          midpoint.disconnect();
          play();
        },
        { rootMargin: `${inset}px 0px`, threshold: 0 },
      );
      observer = midpoint;
      midpoint.observe(lcd);
    };
    observeMidpoint();
    window.addEventListener("resize", observeMidpoint);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", observeMidpoint);
    };
  }, [enabled]);

  return {
    lcdRef,
    cancelAutoplay: () => {
      consumed.current = true;
    },
  };
}
