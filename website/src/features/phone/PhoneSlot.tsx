import { reportError, track } from "../shell/analytics";
import * as stylex from "@stylexjs/stylex";
import { media } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { Nokia3310Sketch } from "@heywood.dev/phone-3d/sketch";
import { ClientOnly } from "@tanstack/react-router";
import {
  lazy,
  memo,
  useCallback,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { StageBoundary } from "@heywood.dev/browser-phone/StageBoundary";
import { hasWebGL } from "./webgl";
import { DRAWN } from "@heywood.dev/browser-phone/reveal";
import { getRevealFrame, playReveal, subscribeReveal } from "./reveal-player";
import { DESK_FIT, MOBILE_FIT } from "./stage-frame";
import { loadHomeRuntime } from "./home-runtime";

const styles = stylex.create({
  canvas: { touchAction: "pan-y" },
  fill: { position: "absolute", inset: "-30%" },
  sketch: { zIndex: 1 },
  wide: { display: { default: null, [media.narrow]: "none" } },
  narrow: { display: { default: null, [media.wide]: "none" } },
});

let stageModule: Promise<typeof import("./PhoneStageHost")> | undefined;
const loadStage = () => (stageModule ??= import("./PhoneStageHost"));
// Memoised: the reveal re-renders the slot every frame, the stage never needs it.
const PhoneStageHost = memo(lazy(loadStage));

/** What the phone waits on, and each one's share of the loading bar (the model is the rest). */
const LOADING_SHARE = { page: 0.1, stage: 0.5, firmware: 0.2 } as const;
type Loaded = Record<keyof typeof LOADING_SHARE, boolean>;

/** What the drawing's LCD says when the 3D phone can't load (no WebGL, or its code or model
 *  failed): the page and its links still work around it. */
const CANT_SWITCH_ON = ["Can't switch", "on. Reload", "to try again"] as const;

/** How far the phone's lift (a share of the camera distance) is from rest at its highest. */
const LIFT_FOR_FULL_SHADOW = 0.16;

/**
 * The homepage phone. The server sends it as a technical drawing, its LCD loading; once
 * three.js, the model and the firmware are in, the drawing turns into the 3D phone top to
 * bottom and the phone lifts off the page (reveal.ts). Mounted once per session, like the stage
 * inside it.
 */
export default function PhoneSlot() {
  const [formed, setFormed] = useState(false);
  const [loaded, setLoaded] = useState<Loaded>({ page: false, stage: false, firmware: false });
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let mounted = true;
    const fail = (error?: unknown) => {
      if (error) reportError(error);
      if (mounted) setFailed(true);
    };
    if (!hasWebGL()) fail();
    const mark = (part: keyof Loaded) => () => {
      if (mounted) setLoaded((prev) => ({ ...prev, [part]: true }));
    };
    mark("page")();
    void loadStage().then(mark("stage"), fail);
    void loadHomeRuntime().then(mark("firmware"), fail);
    return () => {
      mounted = false;
    };
  }, []);
  const progress = formed
    ? 1
    : (Object.keys(LOADING_SHARE) as (keyof Loaded)[]).reduce(
        (sum, part) => sum + (loaded[part] ? LOADING_SHARE[part] : 0),
        0,
      );

  const startReveal = useCallback(() => {
    track("phone ready");
    setFormed(true);
    playReveal();
  }, []);

  const onStageError = useCallback((error: unknown) => {
    reportError(error);
    setFailed(true);
  }, []);

  const frame = useSyncExternalStore(subscribeReveal, getRevealFrame, () => DRAWN);

  // The shadow under the phone follows it as it lifts.
  const fill = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = fill.current;
    if (!root) return;
    // R3F creates its canvas after the stage's suspense resolves.
    const applyCanvasStyle = () => {
      const canvas = root.querySelector("canvas");
      if (!canvas) return;
      const { className } = stylex.props(styles.canvas);
      // In dev StyleX adds a readable name beside the atomic class.
      if (className) canvas.classList.add(...className.split(" "));
      observer.disconnect();
    };
    const observer = new MutationObserver(applyCanvasStyle);
    observer.observe(root, { childList: true, subtree: true });
    applyCanvasStyle();
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const phone = fill.current?.closest<HTMLElement>("[data-phone-exhibit]");
    if (!phone) return;
    phone.style.setProperty("--phone-rest", String(Math.min(1, Math.max(0, frame.pose.depth))));
    phone.style.setProperty(
      "--phone-leap",
      String(Math.max(0, frame.pose.lift / LIFT_FOR_FULL_SHADOW)),
    );
  }, [frame]);

  return (
    <div ref={fill} {...stylex.props(styles.fill)} data-phone={formed ? "3d" : "sketch"}>
      <ClientOnly>
        {!failed && (
          <StageBoundary onError={onStageError}>
            <Suspense fallback={null}>
              <PhoneStageHost onFormStart={startReveal} pose={getPose} />
            </Suspense>
          </StageBoundary>
        )}
      </ClientOnly>
      {/* One sketch per breakpoint, each framed like the stage there (PhoneStageHost's fit). If
          the 3D phone can't load, the drawing stays whole and says so on its LCD. */}
      <Nokia3310Sketch
        className={stylex.props(styles.sketch, styles.wide).className}
        fit={DESK_FIT}
        progress={progress}
        lcdText={failed ? CANT_SWITCH_ON : undefined}
        wipe={failed ? 0 : frame.wipe}
      />
      <Nokia3310Sketch
        className={stylex.props(styles.sketch, styles.narrow).className}
        fit={MOBILE_FIT}
        progress={progress}
        lcdText={failed ? CANT_SWITCH_ON : undefined}
        wipe={failed ? 0 : frame.wipe}
      />
    </div>
  );
}

const getPose = () => getRevealFrame().pose;
