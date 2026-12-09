import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { instrumentStyles } from "./instrument";
import type { LucideIcon } from "lucide-react";

const styles = stylex.create({
  icon: {
    flex: "none",
  },
});

/** A 1px thin-line icon (lucide, at a fixed 1px stroke whatever its size). */
export function Icon({
  icon: Glyph,
  size = 14,
  style,
}: {
  icon: LucideIcon;
  size?: number;
  style?: StyleXStyles;
}) {
  return (
    <Glyph
      size={size}
      strokeWidth={1}
      absoluteStrokeWidth
      aria-hidden="true"
      focusable="false"
      {...stylex.props(instrumentStyles.element, styles.icon, instrumentStyles.motion, style)}
    />
  );
}
