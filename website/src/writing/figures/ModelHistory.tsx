import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { FullWidthViewport } from "../FullWidthViewport";
import { MODEL_VERSIONS } from "./model-history";
import { Figure } from "./parts";

const ModelStage = lazy(() => import("./ModelStage"));

type Stage = "waiting" | "loading" | "ready" | "failed";

// The ruler travels one more interval after the last version reaches the marker.
const INTERVALS = MODEL_VERSIONS.length;
const LAST = INTERVALS - 1;

/** The stage failing to load a model or render leaves a note in its place. */
class StageBoundary extends Component<{ onError: () => void; children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function hasWebGL(): boolean {
  const canvas = document.createElement("canvas");
  return canvas.getContext("webgl2") !== null || canvas.getContext("webgl") !== null;
}

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The phone's 3D model, version by version, along a ruler. The figure pins to the window and
 * scrolling on down travels the ruler sideways under the "here" mark: the version at the mark is on
 * the stage. Choosing a version on the ruler scrolls to it. The phone leans towards the pointer
 * and against the device's tilt. The models load when the figure nears the screen.
 */
export function ModelHistory({ caption }: { caption: ReactNode }) {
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
    <Figure kind="models" caption={caption}>
      <div
        className="fig-models"
        ref={travelRef}
        style={{ "--intervals": INTERVALS } as CSSProperties}
      >
        <div className="fig-models__frame" ref={frameRef}>
          <div className="fig-models__stage" aria-busy={shown !== version.id}>
            {stage !== "waiting" && stage !== "failed" && (
              <StageBoundary onError={() => setStage("failed")}>
                <Suspense fallback={null}>
                  <ModelStage version={version} onReady={onReady} />
                </Suspense>
              </StageBoundary>
            )}
          </div>
          <FullWidthViewport className="fig-models__ruler-viewport" mode="clip">
            <div className="fig-models__ruler">
              <div className="fig-models__track" role="radiogroup" aria-label="Version">
                <span className="fig-models__rule" data-post-content aria-hidden="true" />
                <span className="fig-models__end" data-post-content aria-hidden="true" />
                {MODEL_VERSIONS.map((each, index) => (
                  <button
                    key={each.id}
                    ref={(button) => {
                      stopsRef.current[index] = button;
                    }}
                    type="button"
                    role="radio"
                    className="fig-models__stop"
                    aria-checked={index === at}
                    aria-label={`Version ${index + 1}: ${each.detail}`}
                    tabIndex={index === at ? 0 : -1}
                    onClick={() => goTo(index)}
                    onKeyDown={onKeyDown}
                  >
                    <span className="fig-models__tick" data-post-content aria-hidden="true" />
                    <span className="fig-models__number" data-post-content>
                      v{index + 1}
                    </span>
                    <span className="fig-models__detail" data-post-content>
                      {each.detail}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </FullWidthViewport>
          <p className="fig-models__status" role="status">
            {status}
          </p>
        </div>
      </div>
    </Figure>
  );
}
