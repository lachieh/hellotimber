import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { color } from "@hellotimber/instrument-ui/tokens.stylex";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { COMPARISONS, LCD_WIDTH, goldenPixels, type Comparison } from "./manual-vs-golden";
import { Figure } from "../../../components/Figure";
import { Gallery, GalleryItem } from "../../../components/Gallery";
import { focus } from "../../../components/focus";
import { PixelLcd } from "../../../components/phone/Lcd";
import { rhythm, type } from "../../../tokens.stylex";

const styles = stylex.create({
  compare: { display: "grid", gap: rhythm.three },
  label: { color: color.ink2, fontSize: type.label, lineHeight: rhythm.three },
  slider: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr) auto",
    alignItems: "center",
    gap: rhythm.two,
  },
  range: { width: "100%", margin: 0, minHeight: rhythm.four, accentColor: color.ink },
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
          {...stylex.props(focus.ring, styles.range)}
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
