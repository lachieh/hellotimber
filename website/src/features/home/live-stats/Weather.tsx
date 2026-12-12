import * as stylex from "@stylexjs/stylex";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { rhythm } from "@hellotimber/ui/tokens/rhythm.stylex";
import { type as typography } from "@hellotimber/ui/tokens/font.stylex";
import { useEffect, useId, useState } from "react";
import type { Weather as Conditions } from "./sources.server";

const styles = stylex.create({
  wrap: {
    position: "relative",
    display: "inline-block",
    verticalAlign: "middle",
    marginInlineStart: rhythm.step,
  },
  trigger: {
    color: { default: color.ink2, ":hover": color.ink },
    display: "grid",
    placeItems: "center",
    width: rhythm.four,
    height: rhythm.four,
    cursor: "pointer",
  },
  tooltip: {
    position: "absolute",
    insetInlineEnd: "-3rem",
    insetBlockStart: "100%",
    zIndex: 1,
    width: "max-content",
    maxWidth: "min(12rem, 45vw)",
    paddingBlock: rhythm.step,
    paddingInline: rhythm.two,
    backgroundColor: color.paper,
    color: color.ink,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: color.hairline,
    fontSize: typography.label,
    lineHeight: rhythm.three,
  },
});

const cloud = "M6 16h11a3 3 0 0 0 0-6h-1a5 5 0 0 0-9-1 3.5 3.5 0 0 0-1 7Z";
const glyphs = {
  clear:
    "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  partlyCloudy: cloud + "M5 12a4 4 0 1 1 6-6M7 2v1M2 5l1 1M1 11h2",
  cloudy: cloud,
  rain: cloud + "M8 18l-1 3m6-3-1 3m6-3-1 3",
  snow: cloud + "M8 18v4m-2-2h4m6-2v4m-2-2h4",
  storm: cloud + "M13 16l-3 4h4l-2 3",
  fog: "M4 8h16M2 12h20M5 16h14m-10 4h6",
};

function weatherAppearance(
  code: number,
): { label: string; glyph: keyof typeof glyphs } | undefined {
  if (code === 0) return { label: "Clear", glyph: "clear" };
  if (code === 1 || code === 2) return { label: "Partly cloudy", glyph: "partlyCloudy" };
  if (code === 3) return { label: "Overcast", glyph: "cloudy" };
  if (code === 45 || code === 48) return { label: "Fog", glyph: "fog" };
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
    return { label: code < 60 ? "Drizzle" : "Rain", glyph: "rain" };
  }
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: "Snow", glyph: "snow" };
  if ([95, 96, 99].includes(code)) return { label: "Thunderstorms", glyph: "storm" };
}

export function Weather({ conditions }: { conditions: Conditions }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [open]);
  const appearance = weatherAppearance(conditions.code);
  if (!appearance) return null;
  const { temperature, high, low } = conditions;
  return (
    <span
      {...stylex.props(styles.wrap)}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={(event) => {
        if (!event.currentTarget.contains(document.activeElement)) setOpen(false);
      }}
    >
      <button
        {...stylex.props(styles.trigger)}
        type="button"
        aria-label="Weather"
        aria-describedby={id}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={glyphs[appearance.glyph]} />
        </svg>
      </button>
      <span id={id} role="tooltip" hidden={!open} {...stylex.props(styles.tooltip)}>
        {appearance.label}, {Math.round(temperature)}°F. High {Math.round(high)}°, low{" "}
        {Math.round(low)}°.
      </span>
    </span>
  );
}
