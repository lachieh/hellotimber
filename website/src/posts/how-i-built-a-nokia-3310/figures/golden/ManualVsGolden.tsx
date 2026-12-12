import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { color } from "@heywood.dev/ui/tokens/color.stylex";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { COMPARISONS, LCD_WIDTH, goldenPixels, type Comparison } from "./manual-vs-golden";
import { Figure } from "@heywood.dev/ui/figures/Figure";
import { Gallery, GalleryItem } from "@heywood.dev/ui/figures/Gallery";
import { focus } from "@heywood.dev/ui/tokens/focus";
import { PixelLcd } from "../../../../features/phone/components/Lcd";
import { rhythm } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { type } from "@heywood.dev/ui/tokens/font.stylex";

const TRACK = "0.1875rem";
const THUMB = "0.75rem";
const TRACK_IMAGE = `linear-gradient(90deg, transparent var(--lit-from), ${color.signal} var(--lit-from) var(--lit-to), transparent var(--lit-to)), linear-gradient(${color.hairline}, ${color.hairline})`;

/** Where the thumb's centre sits along the track at `percent`, which the thumb's width insets. */
function thumbCentre(percent: number): string {
  return `calc(${THUMB} / 2 + (100% - ${THUMB}) * ${percent / 100})`;
}

const styles = stylex.create({
  compare: { display: "grid", gap: rhythm.three },
  label: { color: color.ink2, fontSize: type.label, lineHeight: rhythm.three },
  slider: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr) auto",
    alignItems: "center",
    gap: rhythm.two,
  },
  // The radio picker's square marker on a hairline, lit in the accent from the middle to the thumb.
  range: {
    width: "100%",
    minHeight: rhythm.four,
    margin: 0,
    appearance: "none",
    backgroundColor: "transparent",
    cursor: "pointer",
    "::-webkit-slider-runnable-track": {
      height: TRACK,
      backgroundImage: TRACK_IMAGE,
      backgroundRepeat: "no-repeat",
      backgroundPosition: "center",
      backgroundSize: "100% 100%, 100% 1px",
    },
    "::-moz-range-track": {
      height: TRACK,
      backgroundImage: TRACK_IMAGE,
      backgroundRepeat: "no-repeat",
      backgroundPosition: "center",
      backgroundSize: "100% 100%, 100% 1px",
    },
    "::-webkit-slider-thumb": {
      appearance: "none",
      width: THUMB,
      height: THUMB,
      marginTop: `calc((${TRACK} - ${THUMB}) / 2)`,
      borderRadius: 0,
      borderWidth: 0,
      backgroundColor: color.paper,
      boxShadow: `inset 0 0 0 1px ${color.ink2}`,
    },
    "::-moz-range-thumb": {
      width: THUMB,
      height: THUMB,
      borderRadius: 0,
      borderWidth: 0,
      backgroundColor: color.paper,
      boxShadow: `inset 0 0 0 1px ${color.ink2}`,
    },
  },
  moved: {
    "::-webkit-slider-thumb": { backgroundColor: color.signal, boxShadow: "none" },
    "::-moz-range-thumb": { backgroundColor: color.signal, boxShadow: "none" },
  },
  lit: (from: string, to: string) => ({ "--lit-from": from, "--lit-to": to }),
});

function ComparisonScreen({
  screen,
  capturedPercent,
}: {
  screen: Comparison;
  capturedPercent: number;
}) {
  const [captured, setCaptured] = useState<Uint8Array | null>(null);
  const [failed, setFailed] = useState(false);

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

  const divider = Math.round((1 - capturedPercent / 100) * LCD_WIDTH);
  const pixels = useMemo(
    () =>
      captured === null
        ? screen.manual
        : screen.manual.map((pixel, index) =>
            index % LCD_WIDTH < divider ? pixel : captured[index]!,
          ),
    [captured, divider, screen],
  );
  const position = (divider / LCD_WIDTH) * 100;
  const mixed = captured !== null && divider > 0 && divider < LCD_WIDTH;
  let version = "recreated";
  if (mixed) version = `recreated left of ${Math.round(position)}%, captured right`;
  else if (captured !== null && divider === 0) version = "captured";

  return (
    <>
      <PixelLcd
        pixels={pixels}
        dividerPercent={mixed ? position : undefined}
        label={`${screen.label}: ${version}`}
      />
      {captured === null && (
        <span role="status" {...stylex.props(styles.label)}>
          {failed ? "Couldn't load the capture." : "Loading capture…"}
        </span>
      )}
    </>
  );
}

function ManualVsGoldenBody() {
  const [capturedPercent, setCapturedPercent] = useState(50);

  return (
    <div {...stylex.props(styles.compare)}>
      <Gallery label="Screen comparisons" slideWidth="24rem">
        {COMPARISONS.map((screen) => (
          <GalleryItem key={screen.id} description={screen.label}>
            <ComparisonScreen screen={screen} capturedPercent={capturedPercent} />
          </GalleryItem>
        ))}
      </Gallery>
      <div {...stylex.props(styles.label, styles.slider)}>
        <span>Recreated</span>
        <input
          type="range"
          aria-label="Compare screen versions"
          aria-valuetext={`${capturedPercent}% captured`}
          min={0}
          max={100}
          step={1}
          value={capturedPercent}
          onChange={(event) => setCapturedPercent(event.currentTarget.valueAsNumber)}
          {...stylex.props(
            focus.ring,
            styles.range,
            capturedPercent !== 50 && styles.moved,
            styles.lit(
              thumbCentre(Math.min(capturedPercent, 50)),
              thumbCentre(Math.max(capturedPercent, 50)),
            ),
          )}
        />
        <span>Captured</span>
      </div>
    </div>
  );
}

export function ManualVsGolden({ caption, style }: { caption: ReactNode; style?: StyleXStyles }) {
  return (
    <Figure caption={caption} style={style}>
      <ManualVsGoldenBody />
    </Figure>
  );
}
