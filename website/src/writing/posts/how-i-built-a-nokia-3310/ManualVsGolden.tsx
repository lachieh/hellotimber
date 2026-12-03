import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Gallery, GalleryItem } from "../../../components/Gallery";
import { COMPARISONS, difference, goldenPixels } from "./manual-vs-golden";
import { Choices, Choice } from "../../../components/Choices";
import { Figure, flushFigureBody } from "../../../components/Figure";
import { PixelLcd } from "../../../components/phone/Lcd";

/**
 * A screen as it was recreated from screenshots (August), beside the same screen captured from the real
 * firmware, and the pixels where they differ.
 */
const styles = stylex.create({
  compare: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem" },
});

function ManualVsGoldenBody() {
  const [choice, setChoice] = useState(COMPARISONS[0]!.id);
  const [loaded, setLoaded] = useState<{ id: string; pixels: Uint8Array } | null>(null);
  const [failed, setFailed] = useState(false);
  const picked = COMPARISONS.find((candidate) => candidate.id === choice)!;

  useEffect(() => {
    let current = true;
    setFailed(false);
    picked
      .load()
      .then((source) => {
        if (current) setLoaded({ id: picked.id, pixels: goldenPixels(source, picked.golden) });
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [picked]);

  const golden = loaded?.id === choice ? loaded.pixels : null;
  const diff = useMemo(
    () => (golden === null ? null : difference(picked.manual, golden)),
    [golden, picked],
  );
  const status = failed ? "Couldn't load the capture." : golden === null ? "Loading…" : null;

  return (
    <div {...stylex.props(styles.compare)}>
      <Choices label="Screen" value={choice} onChoose={setChoice}>
        {COMPARISONS.map((item) => (
          <Choice key={item.id} id={item.id}>
            {item.label}
          </Choice>
        ))}
      </Choices>
      <Gallery
        restart={choice}
        label="The recreated screen, the captured screen and the difference, side by side"
        // An LCD canvas has no size of its own: 250px at most (it's an 84×48 picture; any larger
        // only fattens its pixels), and never more than most of a narrow window.
        slideWidth="min(250px, 85vw)"
      >
        <GalleryItem label="Recreated" description="Manually recreated from screenshots">
          <PixelLcd pixels={picked.manual} label={`${picked.label}, recreated from screenshots`} />
        </GalleryItem>
        <GalleryItem label="Captured" description={<>Captured from firmware</>}>
          <PixelLcd
            pixels={golden}
            label={`${picked.label}, captured from the v6.39 firmware`}
            status={status}
          />
        </GalleryItem>
        <GalleryItem
          label="Difference"
          description={"Difference between the recreated and captured screens"}
        >
          <PixelLcd
            key={choice}
            pixels={golden}
            highlights={diff?.pixels}
            label={"Difference between the recreated and captured screens"}
            status={status}
          />
        </GalleryItem>
      </Gallery>
    </div>
  );
}

export function ManualVsGolden({ caption, style }: { caption: ReactNode; style?: StyleXStyles }) {
  return (
    <Figure kind="manual-vs-golden" caption={caption} style={style} bodyStyle={flushFigureBody}>
      <ManualVsGoldenBody />
    </Figure>
  );
}
