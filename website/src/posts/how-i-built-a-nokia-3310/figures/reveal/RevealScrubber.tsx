import * as stylex from "@stylexjs/stylex";
import { Nokia3310Sketch } from "@heywood.dev/phone-3d/sketch";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { StageBoundary } from "@heywood.dev/browser-phone/StageBoundary";
import { hasWebGL } from "../../../../features/phone/webgl";
import { REVEAL_MS, revealAt } from "@heywood.dev/browser-phone/reveal";
import { DESK_FIT } from "../../../../features/phone/stage-frame";
import { media } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { focus } from "@heywood.dev/ui/tokens/focus";
import { VisuallyHidden } from "@heywood.dev/ui/layout/VisuallyHidden";
import { SpecSheet, Spec } from "@heywood.dev/ui/layout/SpecSheet";
import { Figure, FigureButton, FigureNote } from "@heywood.dev/ui/figures/Figure";

const styles = stylex.create({
  body: { overflow: "clip" },
  reveal: {
    display: "grid",
    gridTemplateColumns: { default: "17rem minmax(0, 1fr)", [media.narrow]: "minmax(0, 1fr)" },
    gap: "2rem 2.5rem",
    alignItems: "start",
  },
  // Room for the phone's lift, which the figure clips.
  stage: {
    position: "relative",
    height: { default: "24rem", [media.narrow]: "20rem" },
    width: { default: "calc(24rem * 0.55)", [media.narrow]: "calc(20rem * 0.55)" },
    marginBlock: "2rem",
    marginInline: "1rem",
    justifySelf: { default: null, [media.narrow]: "center" },
  },
  fill: { position: "absolute", inset: "-30%" },
  sketch: { zIndex: 1 },
  // The canvas overscans the stage; the controls stay on top of it.
  side: { position: "relative", zIndex: 2, display: "grid", gap: "1rem", alignContent: "start" },
  controls: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem" },
  slider: { flex: "1 1 10rem", display: "flex" },
  input: { width: "100%" },
  readout: { maxWidth: "20rem" },
  spec: { gridTemplateColumns: "4.75rem minmax(0, 1fr)" },
  // Wide enough that "Play", "Pause" and "Play again" don't move what's beside it.
  play: {
    minWidth: "6.5rem",
  },
});

const RevealStage = lazy(() => import("./RevealStage"));

/** The drawing's LCD where the 3D phone can't load, as on the homepage. */
const CANT_SWITCH_ON = ["Can't switch", "on here"] as const;

type Stage = "waiting" | "loading" | "ready" | "drawing-only";

const percent = (share: number) => `${Math.round(share * 100)}%`;

/**
 * The homepage's reveal, scrubbable: the drawing over the real 3D phone, and a slider through the
 * same `revealAt(ms)` the homepage plays. The 3D phone loads when the figure nears the screen; with
 * no WebGL the drawing and its numbers stay.
 */
export function RevealScrubber({ caption }: { caption: ReactNode }) {
  return (
    <Figure caption={caption} bodyStyle={styles.body}>
      <RevealScrubberBody />
    </Figure>
  );
}

function RevealScrubberBody() {
  const [ms, setMs] = useState(0);
  const msRef = useRef(0);
  msRef.current = ms;
  const [stage, setStage] = useState<Stage>("waiting");
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (frame === null) return;
    if (!hasWebGL()) {
      setStage("drawing-only");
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
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  // Play: the reveal on the wall clock, from wherever the slider is (the start, from the end).
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMs(REVEAL_MS);
      setPlaying(false);
      return;
    }
    const from = msRef.current >= REVEAL_MS ? 0 : msRef.current;
    const start = performance.now() - from;
    let raf = requestAnimationFrame(function tick(now) {
      const next = Math.min(REVEAL_MS, now - start);
      setMs(next);
      if (next >= REVEAL_MS) setPlaying(false);
      else raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const frame = revealAt(ms);
  const ready = stage === "ready";
  const status =
    stage === "drawing-only"
      ? "This browser can't draw the 3D phone; the drawing and the numbers still follow the slider."
      : ready
        ? undefined
        : "Loading the 3D phone…";
  return (
    <div {...stylex.props(styles.reveal)} ref={frameRef}>
      <div {...stylex.props(styles.stage)}>
        <div {...stylex.props(styles.fill)}>
          {(stage === "loading" || ready) && (
            <StageBoundary onError={() => setStage("drawing-only")}>
              <Suspense fallback={null}>
                <RevealStage
                  fit={DESK_FIT}
                  pose={() => revealAt(msRef.current).pose}
                  onFormStart={() => setStage("ready")}
                />
              </Suspense>
            </StageBoundary>
          )}
          <Nokia3310Sketch
            className={stylex.props(styles.sketch).className}
            fit={DESK_FIT}
            progress={1}
            lcdText={stage === "drawing-only" ? CANT_SWITCH_ON : undefined}
            wipe={ready ? frame.wipe : 0}
          />
        </div>
      </div>
      <div {...stylex.props(styles.side)}>
        <div {...stylex.props(styles.controls)}>
          <FigureButton style={styles.play} onClick={() => setPlaying((now) => !now)}>
            {playing ? "Pause" : ms >= REVEAL_MS ? "Play again" : "Play"}
          </FigureButton>
          <label {...stylex.props(styles.slider)}>
            <VisuallyHidden as="span">Time into the reveal</VisuallyHidden>
            <input
              {...stylex.props(focus.ring, styles.input)}
              type="range"
              min={0}
              max={REVEAL_MS}
              step={10}
              value={Math.round(ms)}
              aria-valuetext={`${Math.round(ms)} milliseconds`}
              onChange={(event) => {
                setPlaying(false);
                setMs(Number(event.target.value));
              }}
            />
          </label>
        </div>
        <SpecSheet style={styles.readout} label="The reveal at this instant">
          <Spec style={styles.spec} term="Time">
            {Math.round(ms)} of {REVEAL_MS} ms
          </Spec>
          <Spec style={styles.spec} term="Wipe">
            {percent(frame.wipe)}
          </Spec>
          <Spec style={styles.spec} term="Depth">
            {percent(frame.pose.depth)}
          </Spec>
          <Spec style={styles.spec} term="Size">
            {(1 / (1 - frame.pose.lift)).toFixed(2)}×
          </Spec>
        </SpecSheet>
        {status !== undefined && <FigureNote>{status}</FigureNote>}
      </div>
    </div>
  );
}
