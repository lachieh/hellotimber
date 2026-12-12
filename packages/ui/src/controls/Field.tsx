import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { instrument } from "../tokens/color.stylex";
import { instrumentFont } from "../tokens/font.stylex";
import { instrumentStyles } from "./instrument";
import type { ComponentProps, ReactNode } from "react";
import { numberStyle } from "./Readout";

const styles = stylex.create({
  form: {
    display: "grid",
    gap: "8px",
    paddingTop: { default: null, ":not(:first-child)": "10px" },
    borderTopWidth: { default: null, ":not(:first-child)": "1px" },
    borderTopStyle: { default: null, ":not(:first-child)": "dotted" },
    borderTopColor: { default: null, ":not(:first-child)": instrument.line },
  },
  field: {
    position: "relative",
    display: "grid",
    gap: "4px",
    color: instrument.text2,
  },
  input: {
    width: "100%",
    paddingTop: "5px",
    paddingRight: "7px",
    paddingBottom: "5px",
    paddingLeft: "7px",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: { default: instrument.lineStrong, ":focus-visible": "transparent" },
    borderRadius: { default: "3px", ":focus-visible": "2px" },
    backgroundColor: instrument.bg,
    color: instrument.text,
    fontFamily: instrumentFont.mono,
    fontSize: "11px",
    lineHeight: 1.45,
    resize: "vertical",
    "::placeholder": { color: instrument.text3 },
    outline: { default: null, ":focus-visible": `1px solid ${instrument.signal}` },
    outlineOffset: { default: null, ":focus-visible": "-1px" },
  },
  count: {
    position: "absolute",
    top: "0",
    right: "0",
    color: instrument.text3,
    fontSize: "10px",
  },
});

export function Field({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return (
    <label
      {...stylex.props(instrumentStyles.element, styles.field, instrumentStyles.motion, style)}
    >
      {children}
    </label>
  );
}
export function FieldInput({
  style,
  ...props
}: Omit<ComponentProps<"input">, "className" | "style"> & { style?: StyleXStyles }) {
  return (
    <input
      {...props}
      {...stylex.props(
        instrumentStyles.element,
        instrumentStyles.focus,
        styles.input,
        instrumentStyles.motion,
        style,
      )}
    />
  );
}
export function FieldTextarea({
  style,
  ...props
}: Omit<ComponentProps<"textarea">, "className" | "style"> & { style?: StyleXStyles }) {
  return (
    <textarea
      {...props}
      {...stylex.props(
        instrumentStyles.element,
        instrumentStyles.focus,
        instrumentStyles.scrollbar,
        styles.input,
        instrumentStyles.motion,
        style,
      )}
    />
  );
}
export function FieldCount({ children }: { children: ReactNode }) {
  return (
    <span
      {...stylex.props(
        instrumentStyles.element,
        numberStyle,
        styles.count,
        instrumentStyles.motion,
      )}
    >
      {children}
    </span>
  );
}
export function FieldForm({
  style,
  ...props
}: Omit<ComponentProps<"form">, "className" | "style"> & { style?: StyleXStyles }) {
  return (
    <form
      {...props}
      {...stylex.props(instrumentStyles.element, styles.form, instrumentStyles.motion, style)}
    />
  );
}
