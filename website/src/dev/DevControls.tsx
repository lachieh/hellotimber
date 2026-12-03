import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { createElement, type ComponentProps } from "react";
import { devColor } from "./dev.stylex";

const styles = stylex.create({
  panel: {
    position: "fixed",
    zIndex: 2147483602,
    display: "grid",
    gap: 8,
    padding: 10,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: devColor.line,
    borderRadius: 8,
    backgroundColor: devColor.bg,
    boxShadow: "0 10px 32px rgba(0, 0, 0, 0.35)",
  },
  button: {
    paddingBlock: 4,
    paddingInline: 10,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: devColor.line,
    borderRadius: 4,
    backgroundColor: "transparent",
    color: devColor.text,
    font: "inherit",
    cursor: { default: "pointer", ":disabled": "default" },
    opacity: { default: null, ":disabled": 0.5 },
  },
  primary: {
    borderColor: devColor.accent,
    backgroundColor: devColor.accent,
    color: "#fff",
  },
  dockButton: {
    backgroundColor: devColor.bg,
    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.25)",
  },
  active: {
    borderColor: devColor.accent,
    color: devColor.accent,
  },
  input: {
    boxSizing: "border-box",
    width: "100%",
    paddingBlock: 6,
    paddingInline: 8,
    resize: "vertical",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: devColor.line,
    borderRadius: 4,
    backgroundColor: devColor.input,
    color: devColor.text,
    font: "inherit",
    outlineWidth: { default: null, ":focus": 2 },
    outlineStyle: { default: null, ":focus": "solid" },
    outlineColor: { default: null, ":focus": devColor.accent },
    outlineOffset: { default: null, ":focus": -1 },
  },
  actions: {
    display: "flex",
    gap: 6,
  },
  spacer: {
    flex: 1,
  },
  error: {
    margin: 0,
    color: devColor.error,
  },
});

export function DevPanel({
  as = "div",
  style,
  ...props
}: Omit<ComponentProps<"section">, "className" | "style"> & {
  as?: "div" | "section";
  style?: StyleXStyles;
}) {
  return createElement(as, { ...props, ...stylex.props(styles.panel, style) });
}

export function DevButton({
  primary = false,
  style,
  ...props
}: Omit<ComponentProps<"button">, "className" | "style" | "type"> & {
  primary?: boolean;
  style?: StyleXStyles;
}) {
  return (
    <button
      type="button"
      {...props}
      {...stylex.props(styles.button, primary && styles.primary, style)}
    />
  );
}

export function DevDockButton({
  active,
  style,
  ...props
}: Omit<ComponentProps<typeof DevButton>, "primary"> & { active: boolean }) {
  return <DevButton {...props} style={[styles.dockButton, active && styles.active, style]} />;
}

export function DevInput({
  style,
  ...props
}: Omit<ComponentProps<"textarea">, "className" | "style"> & { style?: StyleXStyles }) {
  return <textarea {...props} {...stylex.props(styles.input, style)} />;
}

export function DevActions({
  style,
  ...props
}: Omit<ComponentProps<"div">, "className" | "style"> & { style?: StyleXStyles }) {
  return <div {...props} {...stylex.props(styles.actions, style)} />;
}

export function DevSpacer({ style }: { style?: StyleXStyles }) {
  return <span {...stylex.props(styles.spacer, style)} />;
}

export function DevError({
  style,
  ...props
}: Omit<ComponentProps<"p">, "className" | "style"> & { style?: StyleXStyles }) {
  return <p {...props} {...stylex.props(styles.error, style)} />;
}
