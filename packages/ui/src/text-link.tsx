import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ComponentProps } from "react";
import { color } from "./tokens/color.stylex";
import { ease } from "./tokens/rhythm.stylex";
import { focus } from "./tokens/focus";

const styles = stylex.create({
  link: {
    color: "inherit",
    textDecorationLine: "underline",
    textDecorationThickness: "1px",
    textDecorationColor: {
      default: `color-mix(in oklch, ${color.ink} 35%, transparent)`,
      ":hover": color.ink,
    },
    textUnderlineOffset: "0.22em",
    transitionProperty: "text-decoration-color",
    transitionDuration: "150ms",
    transitionTimingFunction: ease.out,
  },
  bare: {
    textDecorationLine: "none",
  },
});

export interface TextLinkProps extends Omit<ComponentProps<"a">, "className" | "style"> {
  /** No underline: a name or a row that is plainly a link already. */
  bare?: boolean;
  style?: StyleXStyles;
}

export function TextLink({ bare = false, style, ...props }: TextLinkProps) {
  return <a {...props} {...stylex.props(focus.ring, styles.link, bare && styles.bare, style)} />;
}
