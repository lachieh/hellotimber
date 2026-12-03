import * as stylex from "@stylexjs/stylex";
import { createElement, type HTMLAttributes } from "react";

const styles = stylex.create({
  hidden: {
    position: "absolute",
    width: 1,
    height: 1,
    margin: 0,
    padding: 0,
    overflow: "hidden",
    clip: "rect(0, 0, 0, 0)",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
    borderStyle: "none",
  },
});

/** Text for assistive technology only: read out, never drawn. A `<p>` unless `as` says otherwise. */
export function VisuallyHidden({
  as = "p",
  ...props
}: { as?: "p" | "span" | "div" | "output" } & Omit<
  HTMLAttributes<HTMLElement>,
  "className" | "style"
>) {
  return createElement(as, { ...props, ...stylex.props(styles.hidden) });
}
