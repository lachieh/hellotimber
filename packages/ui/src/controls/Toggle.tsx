import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { instrument } from "../tokens/color.stylex";
import { instrumentFont } from "../tokens/font.stylex";
import { instrumentStyles } from "./instrument";

const styles = stylex.create({
  toggle: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    height: "22px",
    paddingTop: "0",
    paddingRight: "0",
    paddingBottom: "0",
    paddingLeft: "0",
    borderWidth: "0px",
    borderStyle: "none",
    borderColor: "currentColor",
    backgroundColor: "transparent",
    backgroundPosition: "0px 0px",
    color: { default: instrument.text2, ":disabled": instrument.text3 },
    fontWeight: 400,
    fontSize: "12px",
    lineHeight: 1,
    fontFamily: instrumentFont.sans,
    fontKerning: "auto",
    cursor: { default: "pointer", ":disabled": "default" },
  },
  track: {
    position: "relative",
    width: "26px",
    height: "12px",
    "::before": {
      content: '""',
      position: "absolute",
      left: "0",
      right: "0",
      top: "5px",
      height: "2px",
      borderRadius: "1px",
      backgroundColor: instrument.lineStrong,
      transitionProperty: "background-color",
      transitionDuration: "160ms",
      transitionTimingFunction: "ease-out",
    },
  },
  thumb: {
    position: "absolute",
    top: "1px",
    left: "0",
    width: "10px",
    height: "10px",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: instrument.text2,
    borderRadius: "50%",
    backgroundColor: instrument.surface3,
    transitionProperty: "transform, background-color, border-color",
    transitionDuration: "180ms, 160ms, 160ms",
    transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1), ease-out, ease-out",
  },
  on: {
    "::before": { backgroundColor: instrument.signal },
  },
  checked: {
    transform: "translateX(16px)",
    borderColor: instrument.signal,
    backgroundColor: instrument.signal,
    boxShadow: "0 0 6px rgba(143, 227, 165, 0.4)",
  },
});

/** A 2px switch. */
export function Toggle({
  label,
  checked,
  onChange,
  disabled,
  style,
}: {
  style?: StyleXStyles;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      {...stylex.props(
        instrumentStyles.element,
        instrumentStyles.focus,
        styles.toggle,
        instrumentStyles.motion,
        style,
      )}
    >
      <span {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>{label}</span>
      <span
        aria-hidden="true"
        {...stylex.props(
          instrumentStyles.element,
          styles.track,
          checked && styles.on,
          instrumentStyles.motion,
        )}
      >
        <span
          {...stylex.props(
            instrumentStyles.element,
            styles.thumb,
            checked && styles.checked,
            instrumentStyles.motion,
          )}
        />
      </span>
    </button>
  );
}
