import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { color } from "@heywood.dev/ui/tokens/color.stylex";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { COMPARISONS, LCD_WIDTH, goldenPixels, type Comparison } from "./manual-vs-golden";
import { Figure } from "@heywood.dev/ui/figures/Figure";
import { Gallery, GalleryItem } from "@heywood.dev/ui/figures/Gallery";
import { focus } from "@heywood.dev/ui/tokens/focus";
import { PixelLcd } from "../../../../features/phone/components/Lcd";
import { rhythm } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { type } from "@heywood.dev/ui/tokens/font.stylex";

const GLASS_LEFT = "0.5rem";
const GLASS_WIDTH = "(100% - 1rem)";
const PIXEL_PADDING = 0.04;
const SLIDE_REMS = 24;
const pixelPaddingShareOfGlass = ({ lcd, glass }: { lcd: number; glass: number }) =>
  (PIXEL_PADDING * lcd) / glass;

const KEY_STEPS: Record<string, (glassPercent: number) => number> = {
  ArrowLeft: (glassPercent) => glassPercent - 1,
  ArrowDown: (glassPercent) => glassPercent - 1,
  ArrowRight: (glassPercent) => glassPercent + 1,
  ArrowUp: (glassPercent) => glassPercent + 1,
  PageDown: (glassPercent) => glassPercent - 10,
  PageUp: (glassPercent) => glassPercent + 10,
  Home: () => 0,
  End: () => 100,
};

const styles = stylex.create({
  label: { color: color.ink2, fontSize: type.label, lineHeight: rhythm.four },
  wipe: { position: "relative", minHeight: rhythm.six },
  end: { position: "absolute", top: 0 },
  start: { left: "0.5rem" },
  finish: { right: "0.5rem" },
  track: {
    position: "absolute",
    top: 0,
    left: GLASS_LEFT,
    width: `calc(${GLASS_WIDTH})`,
    height: 0,
  },
  grabber: (left: string) => ({
    position: "absolute",
    top: 0,
    left,
    zIndex: 1,
    display: "grid",
    placeItems: "center",
    width: rhythm.four,
    height: rhythm.four,
    marginLeft: `calc(${rhythm.four} / -2)`,
    backgroundColor: color.signal,
    color: color.ink2,
    cursor: "ew-resize",
    touchAction: "none",
    "::before": { content: '""', position: "absolute", inset: "-0.625rem" },
  }),
  icon: { display: "block", width: "1rem", height: "1rem" },
});

function ComparisonScreen({ screen }: { screen: Comparison }) {
  const [glassPercent, setGlassPercent] = useState(50);
  const [captured, setCaptured] = useState<Uint8Array | null>(null);
  const [failed, setFailed] = useState(false);
  const [padding, setPadding] = useState(() =>
    pixelPaddingShareOfGlass({ lcd: SLIDE_REMS, glass: SLIDE_REMS - 1 }),
  );
  const wipeRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLSpanElement>(null);
  const pressOffsetFromCentre = useRef(0);

  useEffect(() => {
    const wipe = wipeRef.current;
    const track = trackRef.current;
    if (wipe === null || track === null) return;
    const measure = () => {
      const glass = track.getBoundingClientRect().width;
      if (glass > 0)
        setPadding(pixelPaddingShareOfGlass({ lcd: wipe.getBoundingClientRect().width, glass }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wipe);
    return () => observer.disconnect();
  }, []);

  const centre = (event: PointerEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return event.clientX - (rect.left + rect.width / 2);
  };
  const follow = (event: PointerEvent<HTMLElement>) => {
    const track = trackRef.current?.getBoundingClientRect();
    if (track === undefined || track.width === 0) return;
    const fraction = (event.clientX - pressOffsetFromCentre.current - track.left) / track.width;
    setGlassPercent(Math.round(Math.min(1, Math.max(0, fraction)) * 100));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const step = KEY_STEPS[event.key];
    if (step === undefined) return;
    event.preventDefault();
    setGlassPercent(Math.min(100, Math.max(0, step(glassPercent))));
  };

  useEffect(() => {
    let current = true;
    screen
      .load()
      .then((source) => {
        if (current) setCaptured(goldenPixels(source, screen.golden));
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [screen]);

  const acrossPixels = (glassPercent / 100 - padding) / (1 - 2 * padding);
  const divider = Math.min(LCD_WIDTH, Math.max(0, Math.round(acrossPixels * LCD_WIDTH)));
  const pixels = useMemo(
    () =>
      captured === null
        ? screen.manual
        : screen.manual.map((pixel, index) =>
            index % LCD_WIDTH < divider ? pixel : captured[index]!,
          ),
    [captured, divider, screen],
  );
  const snappedAcrossPixels =
    acrossPixels >= 0 && acrossPixels <= 1 ? divider / LCD_WIDTH : acrossPixels;
  const at = snappedAcrossPixels * 100;
  const mixed = captured !== null && divider > 0 && divider < LCD_WIDTH;
  let version = "recreated";
  if (mixed) version = `recreated left of ${Math.round(at)}%, captured right`;
  else if (captured !== null && divider === 0) version = "captured";

  return (
    <>
      <PixelLcd
        pixels={pixels}
        dividerPercent={captured === null ? undefined : at}
        label={`${screen.label}: ${version}`}
      />
      <div ref={wipeRef} {...stylex.props(styles.label, styles.wipe)}>
        <span aria-hidden="true" {...stylex.props(styles.end, styles.start)}>
          Recreated
        </span>
        <span aria-hidden="true" {...stylex.props(styles.end, styles.finish)}>
          Captured
        </span>
        <span ref={trackRef} aria-hidden="true" {...stylex.props(styles.track)} />
        {captured !== null && (
          <span
            role="slider"
            tabIndex={0}
            aria-label={`Compare versions of the ${screen.label}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={glassPercent}
            aria-valuetext={`Recreated left of ${Math.round((divider / LCD_WIDTH) * 100)}%, captured right`}
            aria-orientation="horizontal"
            onKeyDown={onKeyDown}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              pressOffsetFromCentre.current = centre(event);
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) follow(event);
            }}
            {...stylex.props(
              focus.ring,
              styles.grabber(
                `calc(${GLASS_LEFT} + ${GLASS_WIDTH} * ${padding + snappedAcrossPixels * (1 - 2 * padding)})`,
              ),
            )}
          >
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="square"
              {...stylex.props(styles.icon)}
            >
              <path d="M2 8h12M5 5 2 8l3 3M11 5l3 3-3 3" />
            </svg>
          </span>
        )}
      </div>
      {captured === null && (
        <span role="status" {...stylex.props(styles.label)}>
          {failed ? "Couldn't load the capture." : "Loading capture…"}
        </span>
      )}
    </>
  );
}

export function ManualVsGolden({ caption, style }: { caption: ReactNode; style?: StyleXStyles }) {
  return (
    <Figure caption={caption} style={style}>
      <Gallery label="Screen comparisons" slideWidth={`${SLIDE_REMS}rem`}>
        {COMPARISONS.map((screen) => (
          <GalleryItem key={screen.id} description={screen.label} descriptionPlacement="above">
            <ComparisonScreen screen={screen} />
          </GalleryItem>
        ))}
      </Gallery>
    </Figure>
  );
}
