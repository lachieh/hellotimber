import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { instrument } from "../tokens/color.stylex";
import { instrumentFont } from "../tokens/font.stylex";
import { instrumentStyles } from "./instrument";
import { useId, useRef, type KeyboardEvent } from "react";

const styles = stylex.create({
  segmented: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
  },
  label: {
    color: instrument.text2,
  },
  group: {
    display: "inline-flex",
    paddingTop: "2px",
    paddingRight: "2px",
    paddingBottom: "2px",
    paddingLeft: "2px",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: instrument.lineStrong,
    borderRadius: "4px",
    backgroundColor: instrument.bg,
  },
  button: {
    height: "20px",
    paddingTop: "0",
    paddingRight: "8px",
    paddingBottom: "0",
    paddingLeft: "8px",
    borderWidth: "0px",
    borderStyle: "none",
    borderColor: "currentColor",
    borderRadius: "2px",
    backgroundColor: "transparent",
    backgroundPosition: "0px 0px",
    color: instrument.text2,
    fontWeight: 500,
    fontSize: "11px",
    lineHeight: 1,
    fontFamily: instrumentFont.sans,
    fontKerning: "auto",
    cursor: "pointer",
  },
  checked: {
    backgroundPositionX: "0%",
    backgroundPositionY: "0%",
    backgroundColor: instrument.surface3,
    color: instrument.text,
    boxShadow: `inset 0 -1px 0 ${instrument.signal}`,
  },
});

/** A segmented control: one choice of a few, as a radio group with arrow-key movement. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  style,
}: {
  style?: StyleXStyles;
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    const index = options.findIndex((option) => option.value === value);
    const next = (index + by + options.length) % options.length;
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  };
  return (
    <div
      {...stylex.props(instrumentStyles.element, styles.segmented, instrumentStyles.motion, style)}
    >
      <span
        id={id}
        {...stylex.props(instrumentStyles.element, styles.label, instrumentStyles.motion)}
      >
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={id}
        onKeyDown={move}
        {...stylex.props(instrumentStyles.element, styles.group, instrumentStyles.motion)}
      >
        {options.map((option, i) => (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[i] = node;
            }}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            tabIndex={option.value === value ? 0 : -1}
            onClick={() => onChange(option.value)}
            {...stylex.props(
              instrumentStyles.element,
              instrumentStyles.focus,
              styles.button,
              option.value === value && styles.checked,
              instrumentStyles.motion,
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
