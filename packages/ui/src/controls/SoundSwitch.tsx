import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { color } from "../tokens/color.stylex";
import { ease } from "../tokens/rhythm.stylex";
import { focus } from "../tokens/focus";

const styles = stylex.create({
  control: {
    display: "inline-flex",
    alignItems: "center",
    gap: "0.5rem",
    marginBlock: "-0.375rem",
    marginInline: 0,
    paddingBlock: "0.375rem",
    paddingInline: 0,
    borderWidth: 0,
    borderStyle: "none",
    backgroundColor: "transparent",
    backgroundImage: "none",
    backgroundPosition: "0px 0px",
    color: "inherit",
    font: "inherit",
    fontWeight: 600,
    cursor: "pointer",
  },
  lamp: {
    width: "0.5rem",
    height: "0.5rem",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: color.ink,
    borderRadius: "50%",
    transitionProperty: "background-color, border-color",
    transitionDuration: "150ms, 150ms",
    transitionDelay: "0s, 0s",
    transitionBehavior: "normal, normal",
    transitionTimingFunction: `${ease.out}, ${ease.out}`,
  },
  on: { borderColor: color.signal, backgroundColor: color.signal },
  state: { minWidth: "1.75rem", color: color.ink2, fontWeight: 400 },
});

export function SoundSwitch({
  checked,
  onChange,
  style,
}: {
  checked: boolean;
  onChange: () => void;
  style?: StyleXStyles;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      {...stylex.props(focus.ring, styles.control, style)}
    >
      <span aria-hidden="true" {...stylex.props(styles.lamp, checked && styles.on)} />
      Sound
      <span aria-hidden="true" {...stylex.props(styles.state)}>
        {checked ? "On" : "Off"}
      </span>
    </button>
  );
}
