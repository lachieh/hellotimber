import * as stylex from "@stylexjs/stylex";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { font } from "@hellotimber/ui/tokens/font.stylex";
import { media, page } from "@hellotimber/ui/tokens/rhythm.stylex";
import { focus } from "@hellotimber/ui/tokens/focus";
import { versionStop } from "./model-history.stylex";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { StageBoundary } from "@hellotimber/browser-phone/StageBoundary";
import { hasWebGL } from "../../../../features/phone/webgl";
import { FullWidthViewport } from "@hellotimber/ui/layout/FullWidthViewport";
import { MODEL_VERSIONS } from "./model-history";
import { Figure } from "@hellotimber/ui/figures/Figure";

const styles = stylex.create({
  // The figure pins for a run of scrolling; the ruler travels under the here mark.
  travel: {
    // Leave room for the last version and its focus ring on narrow screens.
    "--stop": {
      default: "13rem",
      [media.narrow]: `min(11rem, calc(50vw - ${page.margin} - 1.375rem))`,
    },
    "--step": { default: "45svh", [media.narrow]: "40svh" },
    // Where the rule runs, down from the top of the ruler.
    "--rule": "2rem",
    height: "calc(100svh + var(--intervals) * var(--step))",
  },
  intervals: (count: number) => ({ "--intervals": count }),
  frame: {
    position: "sticky",
    top: 0,
    display: "grid",
    // The measure, rather than the ruler's full length, sets the frame's width.
    gridTemplateColumns: "minmax(0, 1fr)",
    gridTemplateRows: "minmax(0, 1fr) auto auto",
    gap: "0.5rem",
    height: "100svh",
    paddingTop: "1.5rem",
    paddingInline: 0,
    paddingBottom: "1.25rem",
  },
  stage: { minHeight: 0 },
  viewport: { backgroundColor: color.paper },
  ruler: {
    position: "relative",
    paddingBlock: "0.375rem",
    // The here mark, where the version on the stage stands.
    "::after": {
      content: '""',
      position: "absolute",
      top: "calc(0.375rem + var(--rule) - 3px)",
      left: "calc(50% - 3.5px)",
      width: 7,
      height: 7,
      backgroundColor: color.signal,
    },
  },
  track: {
    position: "relative",
    display: "flex",
    width: "max-content",
    marginLeft: "50%",
    transform: "translateX(calc(-1 * var(--at, 0) * var(--stop)))",
  },
  // The rule extends through the end marker, with four minor ticks per interval.
  rule: {
    position: "absolute",
    top: "var(--rule)",
    right: 0,
    left: 0,
    height: 6,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: color.ink,
    backgroundImage: `repeating-linear-gradient(to right, ${color.hairline} 0 1px, transparent 1px calc(var(--stop) / 5))`,
  },
  end: {
    position: "absolute",
    top: "calc(var(--rule) - 5px)",
    left: "calc(100% - 5.5px)",
    width: 11,
    height: 11,
    borderRadius: "50%",
    backgroundColor: color.ink,
  },
  stop: {
    position: "relative",
    display: "grid",
    gridTemplateRows: "var(--rule) auto",
    justifyItems: "start",
    alignContent: "start",
    width: "var(--stop)",
    paddingTop: 0,
    paddingRight: "0.75rem",
    paddingBottom: "0.25rem",
    paddingLeft: 0,
    borderWidth: 0,
    borderStyle: "none",
    backgroundPosition: "0px 0px",
    backgroundColor: "transparent",
    color: color.ink2,
    fontFamily: font.sans,
    fontSize: "1rem",
    fontWeight: 500,
    lineHeight: 1.3,
    fontKerning: "auto",
    textAlign: "left",
    cursor: "pointer",
    touchAction: "manipulation",
  },
  tick: {
    position: "absolute",
    top: "var(--rule)",
    left: 0,
    width: 1,
    height: 11,
    backgroundColor: color.ink,
  },
  number: {
    fontSize: "1.25rem",
    fontWeight: 600,
    lineHeight: 1,
    fontVariantNumeric: "tabular-nums",
  },
  detail: { marginTop: "1.125rem", fontSize: page.label, fontWeight: 400, lineHeight: 1.35 },
  selected: { color: color.ink },
  unselectedDetail: {
    color: { default: null, [stylex.when.ancestor(":hover", versionStop)]: color.ink },
    textDecorationLine: {
      default: null,
      [stylex.when.ancestor(":hover", versionStop)]: "underline",
    },
    textDecorationColor: {
      default: null,
      [stylex.when.ancestor(":hover", versionStop)]:
        `color-mix(in oklch, ${color.ink} 35%, transparent)`,
    },
    textDecorationThickness: {
      default: null,
      [stylex.when.ancestor(":hover", versionStop)]: "1px",
    },
    textUnderlineOffset: { default: null, [stylex.when.ancestor(":hover", versionStop)]: "0.22em" },
  },
  status: { minHeight: "1lh", color: color.ink2, fontSize: page.label, textAlign: "center" },
});

const ModelStage = lazy(() => import("./ModelStage"));

type Stage = "waiting" | "loading" | "ready" | "failed";

// The ruler travels one more interval after the last version reaches the marker.
const INTERVALS = MODEL_VERSIONS.length;
const LAST = INTERVALS - 1;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The phone's 3D model, version by version, along a ruler. The figure pins to the window and
 * scrolling on down travels the ruler sideways under the "here" mark: the version at the mark is on
 * the stage. Choosing a version on the ruler scrolls to it. The phone leans towards the pointer
 * and against the device's tilt. The models load when the figure nears the screen.
 */
export function ModelHistory({ caption }: { caption: ReactNode }) {
  return (
    <Figure caption={caption}>
      <ModelHistoryBody />
    </Figure>
  );
}

function ModelHistoryBody() {
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>("waiting");
  const travelRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const stopsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const version = MODEL_VERSIONS[at]!;

  useEffect(() => {
    const travel = travelRef.current;
    if (travel === null) return;
    if (!hasWebGL()) {
      setStage("failed");
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setStage((now) => (now === "waiting" ? "loading" : now));
          observer.disconnect();
        }
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(travel);
    return () => observer.disconnect();
  }, []);

  // Where the scroll is along the figure's run, from the first tick to the end marker.
  useEffect(() => {
    const travel = travelRef.current;
    const frame = frameRef.current;
    if (travel === null || frame === null) return;
    let pending = 0;
    const measure = () => {
      pending = 0;
      const run = travel.offsetHeight - frame.offsetHeight;
      const top = travel.getBoundingClientRect().top;
      const along = run <= 0 ? 0 : Math.min(1, Math.max(0, -top / run));
      const position = along * INTERVALS;
      const passed = Math.min(LAST, Math.floor(position));
      const scroll = scrollY;
      // A fractional stop can land on the preceding pixel when the browser rounds scrollTo.
      const nextStop = Math.round(top + scroll + ((passed + 1) / INTERVALS) * run);
      travel.style.setProperty("--at", position.toFixed(4));
      setAt(run > 0 && passed < LAST && scroll >= nextStop ? passed + 1 : passed);
    };
    const onScroll = () => {
      if (pending === 0) pending = requestAnimationFrame(measure);
    };
    measure();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
      cancelAnimationFrame(pending);
    };
  }, []);

  const goTo = (index: number) => {
    const travel = travelRef.current;
    const frame = frameRef.current;
    if (travel === null || frame === null) return;
    const run = travel.offsetHeight - frame.offsetHeight;
    const top = travel.getBoundingClientRect().top + scrollY + (index / INTERVALS) * run;
    scrollTo({ top, behavior: still() ? "auto" : "smooth" });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    const to =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? LAST
          : step === 0
            ? null
            : Math.min(LAST, Math.max(0, at + step));
    if (to === null) return;
    event.preventDefault();
    goTo(to);
    // The ruler only moves with the scroll: it's clipped, so focus mustn't scroll it.
    stopsRef.current[to]?.focus({ preventScroll: true });
  };

  const onReady = useCallback((id: string) => {
    setShown(id);
    setStage("ready");
  }, []);

  const status =
    stage === "failed"
      ? "This browser can't draw the 3D phone."
      : shown === null
        ? "Loading the model…"
        : shown !== version.id
          ? "Loading…"
          : at === LAST
            ? ""
            : "Scroll on for the next version.";

  return (
    <div {...stylex.props(styles.travel, styles.intervals(INTERVALS))} ref={travelRef}>
      <div {...stylex.props(styles.frame)} ref={frameRef}>
        <div {...stylex.props(styles.stage)} aria-busy={shown !== version.id}>
          {stage !== "waiting" && stage !== "failed" && (
            <StageBoundary onError={() => setStage("failed")}>
              <Suspense fallback={null}>
                <ModelStage version={version} onReady={onReady} />
              </Suspense>
            </StageBoundary>
          )}
        </div>
        <FullWidthViewport style={styles.viewport} mode="clip">
          <div {...stylex.props(styles.ruler)}>
            <div {...stylex.props(styles.track)} role="radiogroup" aria-label="Version">
              <span {...stylex.props(styles.rule)} data-post-content aria-hidden="true" />
              <span {...stylex.props(styles.end)} data-post-content aria-hidden="true" />
              {MODEL_VERSIONS.map((each, index) => (
                <button
                  key={each.id}
                  ref={(button) => {
                    stopsRef.current[index] = button;
                  }}
                  type="button"
                  role="radio"
                  {...stylex.props(versionStop, focus.ring, styles.stop)}
                  aria-checked={index === at}
                  aria-label={`Version ${index + 1}: ${each.detail}`}
                  tabIndex={index === at ? 0 : -1}
                  onClick={() => goTo(index)}
                  onKeyDown={onKeyDown}
                >
                  <span {...stylex.props(styles.tick)} data-post-content aria-hidden="true" />
                  <span
                    {...stylex.props(styles.number, index === at && styles.selected)}
                    data-post-content
                  >
                    v{index + 1}
                  </span>
                  <span
                    {...stylex.props(
                      styles.detail,
                      index === at ? styles.selected : styles.unselectedDetail,
                    )}
                    data-post-content
                  >
                    {each.detail}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </FullWidthViewport>
        <p {...stylex.props(styles.status)} role="status">
          {status}
        </p>
      </div>
    </div>
  );
}
