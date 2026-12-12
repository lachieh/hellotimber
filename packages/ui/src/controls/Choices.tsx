import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import {
  Children,
  createContext,
  isValidElement,
  use,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { color } from "../tokens/color.stylex";
import { font } from "../tokens/font.stylex";
import { page } from "../tokens/rhythm.stylex";
import { focus } from "../tokens/focus";
import { choiceMarker } from "./choices.stylex";

const styles = stylex.create({
  choices: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(9rem, 1fr))",
    gap: "0 1rem",
  },
  choice: {
    display: "grid",
    alignContent: "start",
    gap: "0.125rem",
    minHeight: "2.75rem",
    paddingTop: "0.5rem",
    paddingInline: 0,
    paddingBottom: "0.375rem",
    borderWidth: 0,
    borderStyle: "none",
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: color.hairline,
    backgroundColor: "transparent",
    backgroundPosition: "0px 0px",
    color: { default: color.ink2, ":hover": color.ink },
    fontFamily: font.sans,
    fontSize: "1rem",
    fontWeight: 500,
    lineHeight: 1.3,
    fontKerning: "auto",
    textAlign: "left",
    cursor: "pointer",
    touchAction: "manipulation",
  },
  chosen: {
    borderTopWidth: 2,
    borderTopColor: color.ink,
    paddingTop: "calc(0.5rem - 1px)",
    color: color.ink,
  },
  label: {
    textDecorationLine: {
      default: null,
      [stylex.when.ancestor(":hover", choiceMarker)]: "underline",
    },
    textDecorationColor: {
      default: null,
      [stylex.when.ancestor(":hover", choiceMarker)]:
        `color-mix(in oklch, ${color.ink} 35%, transparent)`,
    },
    textDecorationThickness: {
      default: null,
      [stylex.when.ancestor(":hover", choiceMarker)]: "1px",
    },
    textUnderlineOffset: {
      default: null,
      [stylex.when.ancestor(":hover", choiceMarker)]: "0.22em",
    },
  },
  detail: {
    color: color.ink2,
    fontSize: page.label,
    fontWeight: 400,
    fontVariantNumeric: "tabular-nums",
  },
});

const ChoicesContext = createContext<{
  value: string;
  onChoose: (id: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
} | null>(null);

/** One choice at a time; arrows move and choose, and choosing again can retry a failed load. */
export function Choices({
  label,
  value,
  onChoose,
  children,
  style,
}: {
  label: string;
  value: string;
  onChoose: (id: string) => void;
  children: ReactNode;
  style?: StyleXStyles;
}) {
  const ids: string[] = [];
  Children.forEach(children, (child) => {
    if (isValidElement<{ id?: unknown }>(child) && typeof child.props.id === "string") {
      ids.push(child.props.id);
    }
  });
  const selected = ids.includes(value) ? value : (ids[0] ?? value);
  const ref = useRef<HTMLDivElement>(null);
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const buttons = Array.from(
      ref.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [],
    );
    const index = buttons.findIndex((button) => button === event.target);
    if (index < 0) return;
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    const to =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : step === 0
            ? null
            : (index + step + buttons.length) % buttons.length;
    if (to === null) return;
    event.preventDefault();
    buttons[to]?.click();
    buttons[to]?.focus();
  };
  return (
    <ChoicesContext value={{ value: selected, onChoose, onKeyDown }}>
      <div ref={ref} role="radiogroup" aria-label={label} {...stylex.props(styles.choices, style)}>
        {children}
      </div>
    </ChoicesContext>
  );
}

/** The label and optional detail for one entry in a Choices group. */
export function Choice({
  id,
  detail,
  children,
  style,
}: {
  id: string;
  detail?: string;
  children: ReactNode;
  style?: StyleXStyles;
}) {
  const context = use(ChoicesContext);
  if (context === null) throw new Error("Choice needs Choices");
  const chosen = context.value === id;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={chosen}
      tabIndex={chosen ? 0 : -1}
      onClick={() => context.onChoose(id)}
      onKeyDown={context.onKeyDown}
      {...stylex.props(
        focus.ring,
        styles.choice,
        chosen && styles.chosen,
        !chosen && choiceMarker,
        style,
      )}
    >
      <span {...stylex.props(!chosen && styles.label)}>{children}</span>
      {detail !== undefined && <span {...stylex.props(styles.detail)}>{detail}</span>}
    </button>
  );
}
