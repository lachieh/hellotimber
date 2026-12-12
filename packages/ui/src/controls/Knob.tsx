import * as stylex from "@stylexjs/stylex";
import { instrument } from "../tokens/color.stylex";
import { instrumentStyles } from "./instrument";
import { useId, useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { RangeProps } from "./Slider";
import { NumberText, Unit } from "./Readout";
import { dialMarker } from "./markers.stylex";

const styles = stylex.create({
  knob: {
    display: "grid",
    gridTemplateColumns: "auto auto",
    gridTemplateRows: "auto auto",
    alignItems: "center",
    columnGap: "8px",
  },
  dial: {
    gridRow: "1 / 3",
    width: "40px",
    height: "40px",
    borderRadius: { default: "50%", ":focus-visible": "50%" },
    cursor: "ns-resize",
    touchAction: "none",
    outlineOffset: { default: null, ":focus-visible": "1px" },
  },
  svg: {
    width: "100%",
    height: "100%",
    overflow: "visible",
  },
  track: {
    fill: "none",
    strokeWidth: 1.5,
    strokeLinecap: "round",
    vectorEffect: "non-scaling-stroke",
    stroke: instrument.lineStrong,
  },
  value: {
    fill: "none",
    strokeWidth: 1.5,
    strokeLinecap: "round",
    vectorEffect: "non-scaling-stroke",
    stroke: instrument.signal,
  },
  body: {
    fill: "#1f2225",
    stroke: { default: "#4a4f55", [stylex.when.ancestor(":hover", dialMarker)]: "#6a7077" },
    strokeWidth: 1,
    vectorEffect: "non-scaling-stroke",
  },
  pointer: {
    stroke: instrument.text,
    strokeWidth: 1.5,
    strokeLinecap: "round",
    vectorEffect: "non-scaling-stroke",
  },
  label: {
    color: instrument.text2,
    alignSelf: "end",
  },
  valueText: {
    alignSelf: "start",
    color: instrument.text,
  },
});

/** Pixels of vertical drag that sweep the knob's whole range. */
const KNOB_DRAG_PX = 160;
/** The knob's sweep, degrees either side of straight up. */
const KNOB_SWEEP = 135;

/** A small rotary knob: drag up or down, or use the arrow, Page and Home/End keys. */
export function Knob({
  label,
  value,
  min,
  max,
  step = 1,
  format = String,
  unit,
  onChange,
  onCommit,
  disabled,
  style,
}: RangeProps) {
  const id = useId();
  const drag = useRef<{ y: number; value: number } | undefined>(undefined);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const t = (value - min) / (max - min);
  const angle = -KNOB_SWEEP + t * 2 * KNOB_SWEEP;
  const arc = describeArc(-KNOB_SWEEP, angle);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const big = Math.max(step, (max - min) / 10);
    const next: Record<string, number> = {
      ArrowUp: value + step,
      ArrowRight: value + step,
      ArrowDown: value - step,
      ArrowLeft: value - step,
      PageUp: value + big,
      PageDown: value - big,
      Home: min,
      End: max,
    };
    if (!(event.key in next)) return;
    // The page's phone listens for arrows too: the knob keeps the keys it uses.
    event.preventDefault();
    event.stopPropagation();
    onChange(clamp(next[event.key]!));
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { y: event.clientY, value };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current === undefined) return;
    const dy = drag.current.y - event.clientY;
    onChange(clamp(drag.current.value + (dy / KNOB_DRAG_PX) * (max - min)));
  };
  const endDrag = () => {
    if (drag.current === undefined) return;
    drag.current = undefined;
    onCommit?.();
  };
  return (
    <div {...stylex.props(instrumentStyles.element, styles.knob, instrumentStyles.motion, style)}>
      <div
        id={id}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${format(value)}${unit === undefined ? "" : ` ${unit}`}`}
        aria-disabled={disabled}
        onKeyDown={onKeyDown}
        onKeyUp={onCommit}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => {
          onChange(clamp((min + max) / 2));
          onCommit?.();
        }}
        {...stylex.props(
          instrumentStyles.element,
          instrumentStyles.focus,
          dialMarker,
          styles.dial,
          instrumentStyles.motion,
        )}
      >
        <svg
          viewBox="-16 -16 32 32"
          aria-hidden="true"
          {...stylex.props(instrumentStyles.element, styles.svg, instrumentStyles.motion)}
        >
          <path
            d={describeArc(-KNOB_SWEEP, KNOB_SWEEP)}
            {...stylex.props(instrumentStyles.element, styles.track, instrumentStyles.motion)}
          />
          <path
            d={arc}
            {...stylex.props(instrumentStyles.element, styles.value, instrumentStyles.motion)}
          />
          <circle
            r="9"
            {...stylex.props(instrumentStyles.element, styles.body, instrumentStyles.motion)}
          />
          <line
            x1="0"
            y1="-3"
            x2="0"
            y2="-8"
            transform={`rotate(${angle})`}
            {...stylex.props(instrumentStyles.element, styles.pointer, instrumentStyles.motion)}
          />
        </svg>
      </div>
      <span
        aria-hidden="true"
        {...stylex.props(instrumentStyles.element, styles.label, instrumentStyles.motion)}
      >
        {label}
      </span>
      <NumberText style={styles.valueText} aria-hidden="true">
        {format(value)}
        {unit !== undefined && <Unit>{unit}</Unit>}
      </NumberText>
    </div>
  );
}

/** An SVG arc on the knob's 13-unit ring from `from` to `to` degrees (0 = up, clockwise). */
function describeArc(from: number, to: number): string {
  const r = 13;
  const point = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${(r * Math.cos(rad)).toFixed(3)} ${(r * Math.sin(rad)).toFixed(3)}`;
  };
  if (to <= from) return `M ${point(from)}`;
  const large = to - from > 180 ? 1 : 0;
  return `M ${point(from)} A ${r} ${r} 0 ${large} 1 ${point(to)}`;
}
