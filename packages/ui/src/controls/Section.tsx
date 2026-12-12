import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { instrument } from "../tokens/color.stylex";
import { instrumentFont } from "../tokens/font.stylex";
import { instrumentStyles } from "./instrument";
import { useId, type ReactNode } from "react";

const styles = stylex.create({
  section: {
    borderTopWidth: { default: null, ":not(:first-child)": "1px" },
    borderTopStyle: { default: null, ":not(:first-child)": "solid" },
    borderTopColor: { default: null, ":not(:first-child)": instrument.line },
  },
  head: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    height: "30px",
    paddingTop: "0",
    paddingRight: "6px",
    paddingBottom: "0",
    paddingLeft: "4px",
    position: "sticky",
    top: "0",
    zIndex: 1,
    backgroundColor: instrument.surface,
  },
  title: {
    flex: "1",
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
    fontSize: "12px",
  },
  button: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    width: "100%",
    height: "26px",
    paddingTop: "0",
    paddingRight: "6px",
    paddingBottom: "0",
    paddingLeft: "4px",
    borderWidth: "0px",
    borderStyle: "none",
    borderColor: "currentColor",
    backgroundColor: "transparent",
    backgroundPosition: "0px 0px",
    color: instrument.text,
    fontWeight: 600,
    fontSize: "12px",
    lineHeight: 1,
    fontFamily: instrumentFont.sans,
    fontKerning: "auto",
    letterSpacing: "-0.005em",
    textAlign: "left",
    cursor: "pointer",
  },
  actions: {
    display: "flex",
    gap: "2px",
  },
  body: {
    display: "grid",
    gap: "10px",
    paddingTop: "2px",
    paddingRight: "14px",
    paddingBottom: "14px",
    paddingLeft: "14px",
  },
  chevron: {
    width: "10px",
    height: "10px",
    flex: "none",
    fill: "none",
    stroke: instrument.text3,
    strokeWidth: 1,
    vectorEffect: "non-scaling-stroke",
    transitionProperty: "transform",
    transitionDuration: "160ms",
    transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
  },
  expanded: {
    transform: "rotate(90deg)",
  },
});

/** A titled group in a tab, collapsible. */
export function Section({
  title,
  children,
  actions,
  open,
  onToggle,
  style,
}: {
  style?: StyleXStyles;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  open: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  return (
    <section
      {...stylex.props(instrumentStyles.element, styles.section, instrumentStyles.motion, style)}
    >
      <header {...stylex.props(instrumentStyles.element, styles.head, instrumentStyles.motion)}>
        <h3 {...stylex.props(instrumentStyles.element, styles.title, instrumentStyles.motion)}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={onToggle}
            {...stylex.props(
              instrumentStyles.element,
              instrumentStyles.focus,
              styles.button,
              instrumentStyles.motion,
            )}
          >
            <Chevron open={open} />
            {title}
          </button>
        </h3>
        {actions !== undefined && (
          <div {...stylex.props(instrumentStyles.element, styles.actions, instrumentStyles.motion)}>
            {actions}
          </div>
        )}
      </header>
      <div
        id={id}
        hidden={!open}
        {...stylex.props(instrumentStyles.element, styles.body, instrumentStyles.motion)}
      >
        {children}
      </div>
    </section>
  );
}

export function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 8 8"
      aria-hidden="true"
      {...stylex.props(
        instrumentStyles.element,
        styles.chevron,
        open && styles.expanded,
        instrumentStyles.motion,
      )}
    >
      <path
        d="M2.5 1.5 5.5 4 2.5 6.5"
        {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}
      />
    </svg>
  );
}
