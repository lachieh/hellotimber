import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { COMPARISONS, difference, goldenPixels } from "./manual-vs-golden";
import { Choices, Choice } from "../../../components/Choices";
import { Figure } from "../../../components/Figure";
import { PixelLcd } from "../../../components/phone/Lcd";

const styles = stylex.create({
  compare: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem" },
  views: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" },
  lcd: { maxWidth: "250px", justifySelf: "center" },
});

const views = ["Difference", "Recreated", "Captured"] as const;

function ManualVsGoldenBody() {
  const [choice, setChoice] = useState(COMPARISONS[0]!.id);
  const [view, setView] = useState<(typeof views)[number]>("Difference");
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

  const labels = {
    Difference: "Difference between the recreated and captured screens",
    Recreated: `${picked.label}, recreated from screenshots`,
    Captured: `${picked.label}, captured from the v6.39 firmware`,
  };

  return (
    <div {...stylex.props(styles.compare)}>
      <Choices label="Screen" value={choice} onChoose={setChoice}>
        {COMPARISONS.map((item) => (
          <Choice key={item.id} id={item.id}>
            {item.label}
          </Choice>
        ))}
      </Choices>
      <Choices
        label="View"
        value={view}
        onChoose={(id) => {
          const selected = views.find((option) => option === id);
          if (selected !== undefined) setView(selected);
        }}
        style={styles.views}
      >
        {views.map((option) => (
          <Choice key={option} id={option}>
            {option}
          </Choice>
        ))}
      </Choices>
      <PixelLcd
        key={view === "Recreated" ? "recreated" : choice}
        pixels={view === "Recreated" ? picked.manual : golden}
        highlights={view === "Difference" ? diff?.pixels : undefined}
        label={labels[view]}
        status={view === "Recreated" ? null : status}
        style={styles.lcd}
      />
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
