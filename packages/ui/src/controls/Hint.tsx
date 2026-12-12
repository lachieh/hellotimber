import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { instrument } from "../tokens/color.stylex";
import { instrumentStyles } from "./instrument";
import type { ComponentProps } from "react";

const styles = stylex.create({
  hint: {
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
    color: instrument.text3,
    fontSize: "11px",
    lineHeight: 1.45,
  },
  warn: {
    color: instrument.amber,
  },
});

export function Hint({
  style,
  warn,
  ...props
}: Omit<ComponentProps<"p">, "className" | "style"> & { style?: StyleXStyles; warn?: boolean }) {
  return (
    <p
      {...props}
      {...stylex.props(
        instrumentStyles.element,
        styles.hint,
        warn && styles.warn,
        instrumentStyles.motion,
        style,
      )}
    />
  );
}
