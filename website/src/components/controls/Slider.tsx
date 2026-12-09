import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { color, instrument, page } from "../../tokens.stylex";
import { instrumentStyles } from "./instrument";
import { useId } from "react";
import { Unit, numberStyle } from "./Readout";

const styles = stylex.create({
  fill: (fill: string) => ({ "--fill": fill }),
  slider: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto",
    alignItems: "baseline",
    gap: "2px 8px",
  },
  label: {
    color: instrument.text2,
  },
  output: {
    color: instrument.text,
  },
  warn: {
    color: instrument.amber,
  },
  input: {
    gridColumn: "1 / -1",
    width: "100%",
    height: "16px",
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
    backgroundColor: "transparent",
    backgroundPosition: "0px 0px",
    appearance: "none",
    cursor: { default: "pointer", ":disabled": "default" },
    // The groove has a lit length up to the value and tick marks every tenth.
    "::-webkit-slider-runnable-track": {
      height: "3px",
      borderRadius: "2px",
      backgroundImage: `repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.12) 0 1px, transparent 1px 10%), linear-gradient(90deg, ${instrument.signal} var(--fill), #050606 var(--fill))`,
      boxShadow: "inset 0 1px 1px rgba(0, 0, 0, 0.8), 0 1px 0 rgba(255, 255, 255, 0.05)",
    },
    "::-moz-range-track": {
      height: "3px",
      borderRadius: "2px",
      backgroundColor: "#050606",
      boxShadow: "inset 0 1px 1px rgba(0, 0, 0, 0.8), 0 1px 0 rgba(255, 255, 255, 0.05)",
    },
    "::-moz-range-progress": {
      height: "3px",
      borderRadius: "2px",
      backgroundColor: instrument.signal,
    },
    "::-webkit-slider-thumb": {
      appearance: "none",
      width: "8px",
      height: "14px",
      marginTop: "-5.5px",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: { default: "#5d6268", ":focus-visible": instrument.signal },
      borderRadius: "2px",
      backgroundImage: "linear-gradient(180deg, #3a3e43, #24272a)",
      boxShadow: {
        default: "0 1px 2px rgba(0, 0, 0, 0.6)",
        ":focus-visible": `0 0 0 2px ${instrument.signalDim}`,
      },
    },
    "::-moz-range-thumb": {
      width: "8px",
      height: "14px",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "#5d6268",
      borderRadius: "2px",
      backgroundImage: "linear-gradient(180deg, #3a3e43, #24272a)",
    },
    outlineStyle: { default: null, ":focus-visible": "none" },
    outlineWidth: { default: null, ":focus-visible": "medium" },
    outlineColor: { default: null, ":focus-visible": "currentColor" },
    opacity: { default: null, ":disabled": 0.5 },
  },
  discreteLabel: {
    color: color.ink2,
    fontSize: page.label,
  },
  discreteInput: {
    height: "44px",
    outlineStyle: { default: null, ":focus-visible": "solid" },
    outlineWidth: { default: null, ":focus-visible": 2 },
    outlineColor: { default: null, ":focus-visible": color.ink },
    "::-webkit-slider-runnable-track": {
      backgroundImage: `linear-gradient(90deg, ${instrument.signal} var(--fill), #050606 var(--fill))`,
    },
  },
  stops: {
    gridColumn: "1 / -1",
    display: "flex",
  },
  stop: {
    flexBasis: 0,
    flexGrow: 1,
    color: color.ink2,
    fontSize: page.label,
    textAlign: { default: "center", ":first-child": "left", ":last-child": "right" },
  },
  selectedStop: {
    color: color.ink,
    fontWeight: 650,
  },
  warningTrack: {
    "::-webkit-slider-runnable-track": {
      backgroundImage: `repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.12) 0 1px, transparent 1px 10%), linear-gradient(90deg, ${instrument.amber} var(--fill), #050606 var(--fill))`,
    },
  },
});

export type RangeProps = {
  style?: StyleXStyles;
  label: string;
  value: number;
  onChange: (value: number) => void;
  /** The drag or key press that set the value has ended. */
  onCommit?: () => void;
  disabled?: boolean;
} & (NumericRange | LabelledRange);

interface NumericRange {
  stopLabels?: never;
  min: number;
  max: number;
  step?: number;
  /** The value as shown (units included in `unit`). */
  format?: (value: number) => string;
  unit?: string;
  warn?: boolean;
}

interface LabelledRange {
  /** Labels in order, with values starting at zero. */
  stopLabels: readonly [string, string, ...string[]];
  min?: never;
  max?: never;
  step?: never;
  format?: never;
  unit?: never;
  warn?: never;
}

/** A grooved slider over a native range input (keyboard and assistive tech for free). */
export function Slider({
  label,
  value,
  stopLabels,
  min = 0,
  max = stopLabels ? stopLabels.length - 1 : 0,
  step = 1,
  format = String,
  unit,
  onChange,
  onCommit,
  warn,
  disabled,
  style,
}: RangeProps) {
  const id = useId();
  const valueText = stopLabels?.[value] ?? format(value);
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div {...stylex.props(instrumentStyles.element, styles.slider, instrumentStyles.motion, style)}>
      <label
        htmlFor={id}
        {...stylex.props(
          instrumentStyles.element,
          styles.label,
          instrumentStyles.motion,
          stopLabels && styles.discreteLabel,
        )}
      >
        {label}
      </label>
      {!stopLabels && (
        <output
          htmlFor={id}
          {...stylex.props(
            instrumentStyles.element,
            styles.output,
            warn && styles.warn,
            numberStyle,
            instrumentStyles.motion,
          )}
        >
          {valueText}
          {unit !== undefined && <Unit>{unit}</Unit>}
        </output>
      )}
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={`${valueText}${unit === undefined ? "" : ` ${unit}`}`}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
        {...stylex.props(
          instrumentStyles.element,
          instrumentStyles.focus,
          styles.input,
          stopLabels && styles.discreteInput,
          warn && styles.warningTrack,
          styles.fill(`${fill}%`),
          instrumentStyles.motion,
        )}
      />
      {stopLabels && (
        <div aria-hidden="true" {...stylex.props(styles.stops)}>
          {stopLabels.map((stop, index) => (
            <span key={stop} {...stylex.props(styles.stop, value === index && styles.selectedStop)}>
              {stop}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
