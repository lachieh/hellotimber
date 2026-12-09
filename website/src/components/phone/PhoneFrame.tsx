import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { createContext, type ReactNode, type Ref } from "react";
import { media } from "@hellotimber/instrument-ui/tokens.stylex";

const styles = stylex.create({
  phone: {
    display: "grid",
    gap: "0.875rem",
    justifyItems: "start",
    width: "min(100%, 21rem)",
    justifySelf: { default: null, [media.narrow]: "center" },
  },
  side: {
    width: "100%",
    // Under 40rem the keys need the full width to remain pressable.
    gridTemplateColumns: {
      default: "minmax(0, 3fr) minmax(0, 2fr)",
      "@media (max-width: 40rem)": "minmax(0, 1fr)",
    },
    gap: "1.5rem",
    alignItems: "center",
  },
  explanation: {
    display: "grid",
    gridTemplateColumns: { default: "17rem minmax(0, 1fr)", [media.narrow]: "minmax(0, 1fr)" },
    gap: "2rem 2.5rem",
    alignItems: "start",
  },
});

export const PhoneLayoutContext = createContext(false);

/** The LCD and keys, optionally beside each other when there is room to press them. */
export function PhoneFrame({
  children,
  sideBySide = false,
  ref,
  style,
}: {
  children: ReactNode;
  sideBySide?: boolean;
  ref?: Ref<HTMLDivElement>;
  style?: StyleXStyles;
}) {
  return (
    <PhoneLayoutContext value={sideBySide}>
      <div ref={ref} {...stylex.props(styles.phone, sideBySide && styles.side, style)}>
        {children}
      </div>
    </PhoneLayoutContext>
  );
}

/** A live phone beside the sequence or tree it explains. */
export function PhoneExplanation({
  children,
  ref,
  style,
}: {
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
  style?: StyleXStyles;
}) {
  return (
    <div ref={ref} {...stylex.props(styles.explanation, style)}>
      {children}
    </div>
  );
}
