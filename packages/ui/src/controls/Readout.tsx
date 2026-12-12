import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { instrument } from "../tokens/color.stylex";
import { instrumentFont } from "../tokens/font.stylex";
import { instrumentStyles } from "./instrument";
import type { ReactNode, ComponentProps } from "react";

const styles = stylex.create({
  readoutNumber: { minWidth: 0, overflowWrap: "anywhere" },
  number: {
    fontFamily: instrumentFont.mono,
    fontVariantNumeric: "tabular-nums slashed-zero",
    fontSize: "11px",
    letterSpacing: "0",
  },
  unit: {
    marginLeft: "3px",
    color: instrument.text3,
    fontFamily: instrumentFont.mono,
    fontSize: "10px",
  },
  readouts: {
    display: "grid",
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
  },
  row: {
    display: "grid",
    gridTemplateColumns: "minmax(96px, 40%) minmax(0, 1fr)",
    alignItems: "baseline",
    gap: "8px",
    paddingTop: "3px",
    paddingRight: "0",
    paddingBottom: "3px",
    paddingLeft: "0",
    borderBottomWidth: { default: "1px", ":last-child": "0px" },
    borderBottomStyle: { default: "dotted", ":last-child": "none" },
    borderBottomColor: { default: instrument.line, ":last-child": "currentColor" },
  },
  term: {
    color: instrument.text2,
  },
  value: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
    minWidth: "0",
    color: instrument.text,
  },
  warn: {
    color: instrument.amber,
  },
  led: {
    flex: "none",
    width: "6px",
    height: "6px",
    borderRadius: "50%",
    backgroundColor: "#2a2d30",
    boxShadow: "inset 0 0 0 1px rgba(0, 0, 0, 0.6)",
    alignSelf: "center",
  },
  lit: {
    backgroundColor: instrument.signal,
    boxShadow: "0 0 0 1px rgba(143, 227, 165, 0.25), 0 0 6px 1px rgba(143, 227, 165, 0.45)",
  },
  warningLed: {
    backgroundColor: instrument.amber,
    boxShadow: "0 0 6px 1px rgba(240, 180, 76, 0.45)",
  },
});

/** A label, a value in tabular mono and its unit: one row of a readout table. */
export function Readout({
  label,
  value,
  unit,
  warn,
  children,
  style,
}: {
  style?: StyleXStyles;
  label: string;
  value: ReactNode;
  unit?: string;
  warn?: boolean;
  /** Anything after the value (an LED). */
  children?: ReactNode;
}) {
  return (
    <div {...stylex.props(instrumentStyles.element, styles.row, instrumentStyles.motion, style)}>
      <dt {...stylex.props(instrumentStyles.element, styles.term, instrumentStyles.motion)}>
        {label}
      </dt>
      <dd
        {...stylex.props(
          instrumentStyles.element,
          styles.value,
          warn && styles.warn,
          instrumentStyles.motion,
        )}
      >
        {children}
        <NumberText style={styles.readoutNumber}>{value}</NumberText>
        {unit !== undefined && <Unit>{unit}</Unit>}
      </dd>
    </div>
  );
}

/** A status LED: lit in the signal colour, amber when it warns, dark when off. */
export function Led({
  on,
  warn,
  label,
  style,
}: {
  on: boolean;
  warn?: boolean;
  label: string;
  style?: StyleXStyles;
}) {
  return (
    <span
      role="img"
      aria-label={`${label}: ${on ? "on" : "off"}`}
      {...stylex.props(
        instrumentStyles.element,
        styles.led,
        on && styles.lit,
        on && warn && styles.warningLed,
        instrumentStyles.motion,
        style,
      )}
    />
  );
}

export function Readouts({
  style,
  ...props
}: Omit<ComponentProps<"dl">, "className" | "style"> & { style?: StyleXStyles }) {
  return (
    <dl
      {...props}
      {...stylex.props(instrumentStyles.element, styles.readouts, instrumentStyles.motion, style)}
    />
  );
}
export function Unit({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return (
    <span {...stylex.props(instrumentStyles.element, styles.unit, instrumentStyles.motion, style)}>
      {children}
    </span>
  );
}

export const numberStyle = styles.number;

export function NumberText({
  style,
  ...props
}: Omit<ComponentProps<"span">, "className" | "style"> & { style?: StyleXStyles }) {
  return (
    <span
      {...props}
      {...stylex.props(instrumentStyles.element, styles.number, instrumentStyles.motion, style)}
    />
  );
}
