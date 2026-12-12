import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { instrument } from "../tokens/color.stylex";
import { instrumentFont } from "../tokens/font.stylex";
import { instrumentStyles } from "./instrument";
import type { ComponentProps, ReactNode } from "react";

const styles = stylex.create({
  icon: {
    display: "inline-grid",
    placeItems: "center",
    width: "26px",
    height: "26px",
    paddingTop: "0",
    paddingRight: "0",
    paddingBottom: "0",
    paddingLeft: "0",
    borderWidth: "0px",
    borderStyle: "none",
    borderColor: "currentColor",
    borderRadius: { default: "4px", ":focus-visible": "2px" },
    backgroundColor: { default: "transparent", ":hover:not(:disabled)": instrument.surface2 },
    backgroundPositionX: { default: "0px", ":hover:not(:disabled)": "0%" },
    backgroundPositionY: { default: "0px", ":hover:not(:disabled)": "0%" },
    color: {
      default: instrument.text2,
      ":hover:not(:disabled)": instrument.text,
      ":disabled": instrument.text3,
    },
    cursor: { default: "pointer", ":disabled": "default" },
    transitionProperty: "color, background-color",
    transitionDuration: "120ms, 120ms",
    transitionTimingFunction: "ease-out, ease-out",
    opacity: { default: null, ":disabled": 0.5 },
  },
  button: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    height: "26px",
    paddingTop: "0",
    paddingRight: "10px",
    paddingBottom: "0",
    paddingLeft: "10px",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: {
      default: instrument.lineStrong,
      ":hover:not(:disabled)": "rgba(232, 238, 240, 0.28)",
    },
    borderRadius: { default: "4px", ":focus-visible": "2px" },
    backgroundColor: { default: instrument.surface2, ":hover:not(:disabled)": instrument.surface3 },
    color: { default: instrument.text, ":disabled": instrument.text3 },
    fontWeight: 500,
    fontSize: "12px",
    lineHeight: 1,
    fontFamily: instrumentFont.sans,
    fontKerning: "auto",
    cursor: { default: "pointer", ":disabled": "default" },
    justifySelf: "start",
    transitionProperty: "border-color, background-color",
    transitionDuration: "120ms, 120ms",
    transitionTimingFunction: "ease-out, ease-out",
    transform: { default: null, ":active:not(:disabled)": "translateY(1px)" },
    opacity: { default: null, ":disabled": 0.6 },
  },
  warn: {
    borderColor: "rgba(240, 180, 76, 0.55)",
    backgroundColor: instrument.amberDim,
    color: instrument.amber,
  },
  row: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
  },
});

type ButtonProps = Omit<ComponentProps<"button">, "className" | "style"> & { style?: StyleXStyles };
export function IconButton({ style, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      {...props}
      {...stylex.props(
        instrumentStyles.element,
        instrumentStyles.focus,
        styles.icon,
        instrumentStyles.motion,
        style,
      )}
    />
  );
}
export function Button({
  style,
  warn,
  type = "button",
  ...props
}: ButtonProps & { warn?: boolean }) {
  return (
    <button
      type={type}
      {...props}
      {...stylex.props(
        instrumentStyles.element,
        instrumentStyles.focus,
        styles.button,
        warn && styles.warn,
        instrumentStyles.motion,
        style,
      )}
    />
  );
}
export function ButtonRow({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return (
    <div {...stylex.props(instrumentStyles.element, styles.row, instrumentStyles.motion, style)}>
      {children}
    </div>
  );
}
