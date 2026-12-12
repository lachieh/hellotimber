import { rhythm } from "../tokens/rhythm.stylex";
import { type as typography } from "../tokens/font.stylex";
// A numbered figure, as the catalogue sets one: the exhibit on paper, then its caption under a
// hairline, numbered down the page.
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { Component, type ComponentProps, type ErrorInfo, type ReactNode } from "react";
import { color } from "../tokens/color.stylex";
import { ease, media } from "../tokens/rhythm.stylex";
import { font } from "../tokens/font.stylex";
import { focus } from "../tokens/focus";

/**
 * On a control whose `disabled` changes once the page runs: Firefox restores that state on reload,
 * before React hydrates, which then finds attributes that don't match the server's HTML.
 * (React's button props omit `autoComplete`, hence a spread.)
 */
export const NO_FORM_RESTORE = { autoComplete: "off" } as const;

const styles = stylex.create({
  // The page that holds figures resets the `figure` counter (PostPage).
  figure: {
    counterIncrement: "figure",
    marginBlock: rhythm.three,
    marginInline: 0,
  },
  body: {
    blockSize: {
      default: "auto",
      "@supports (block-size: calc-size(auto, size))": `calc-size(auto, round(up, size, ${rhythm.step}))`,
    },
    paddingTop: rhythm.step,
    paddingBottom: rhythm.four,
  },
  caption: {
    paddingTop: rhythm.step,
    boxShadow: `inset 0 1px ${color.hairline}`,
    color: color.ink2,
    fontSize: typography.label,
    lineHeight: rhythm.three,
    "::before": {
      content: '"Fig. " counter(figure)',
      marginRight: "0.5em",
      color: color.ink,
      fontWeight: 600,
    },
  },
  // A body that failed to render: a caption-sized note in its place, with a way to try it again.
  failed: {
    display: "flex",
    flexWrap: "wrap",
    rowGap: rhythm.step,
    columnGap: rhythm.three,
    alignItems: "baseline",
    marginBlock: rhythm.three,
    marginInline: 0,
    paddingTop: rhythm.step,
    boxShadow: `inset 0 1px ${color.hairline}`,
    color: color.ink2,
    fontSize: typography.label,
    lineHeight: rhythm.three,
  },
  retry: {
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: color.ink,
    font: "inherit",
    textDecorationLine: "underline",
    textDecorationColor: {
      default: `color-mix(in oklch, ${color.ink} 35%, transparent)`,
      ":hover": color.ink,
    },
    textDecorationThickness: "1px",
    textUnderlineOffset: "0.22em",
    cursor: "pointer",
  },
  // For `bodyStyle`: an exhibit that ends in its own controls (a gallery's pager) already leaves
  // room above the caption.
  flush: {
    paddingBottom: 0,
  },
  note: {
    lineHeight: rhythm.three,
    color: color.ink2,
    fontSize: typography.label,
  },
  button: {
    minHeight: rhythm.seven,
    paddingBlock: 0,
    paddingInline: "0.75rem",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: { default: color.ink, ":disabled": color.hairline },
    borderRadius: 2,
    backgroundColor: { default: color.paper, ":active:not(:disabled)": color.ink },
    color: { default: color.ink, ":active:not(:disabled)": color.paper, ":disabled": color.ink2 },
    fontFamily: font.sans,
    fontSize: typography.label,
    fontWeight: 600,
    lineHeight: rhythm.three,
    fontKerning: "auto",
    fontVariantNumeric: "tabular-nums",
    cursor: { default: "pointer", ":disabled": "default" },
    touchAction: "manipulation",
    userSelect: "none",
    transitionProperty: { default: "background-color, color", [media.reducedMotion]: "none" },
    transitionDuration: { default: "100ms", [media.reducedMotion]: "0s" },
    transitionTimingFunction: { default: ease.out, [media.reducedMotion]: "ease" },
  },
});

/**
 * A figure with its caption. What it holds sits in an error boundary: a body that fails shows a
 * note in its place, under the same caption, and the rest of the page still renders. So a figure
 * component only composes `<Figure>` around a body component that owns the hooks.
 */
export function Figure({
  caption,
  children,
  label,
  style,
  bodyStyle,
}: {
  caption: ReactNode;
  children: ReactNode;
  /** What the figure is, for assistive technology: its caption's first words otherwise. */
  label?: string;
  style?: StyleXStyles;
  /** The exhibit's box, above the caption. */
  bodyStyle?: StyleXStyles;
}) {
  return (
    <figure aria-label={label} {...stylex.props(styles.figure, style)}>
      <div {...stylex.props(styles.body, bodyStyle)}>
        <FigureBoundary>{children}</FigureBoundary>
      </div>
      <figcaption {...stylex.props(styles.caption)}>{caption}</figcaption>
    </figure>
  );
}

class FigureBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("A figure failed to render", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="note" {...stylex.props(styles.failed)}>
        <p>This part of the post couldn't be shown.</p>
        <button
          type="button"
          onClick={() => this.setState({ failed: false })}
          {...stylex.props(focus.ring, styles.retry)}
        >
          Try again
        </button>
      </div>
    );
  }
}

/** For a figure's `bodyStyle`: no room under an exhibit that ends in its own row of controls. */
export const flushFigureBody = styles.flush;

/** A line under a figure's exhibit that says what state it's in. */
export function FigureNote({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return <p {...stylex.props(styles.note, style)}>{children}</p>;
}

/** A figure's control: play, step, reset. Inked while pressed. */
export function FigureButton({
  style,
  ...props
}: Omit<ComponentProps<"button">, "className" | "style" | "type"> & {
  style?: StyleXStyles;
}) {
  return (
    <button
      type="button"
      {...NO_FORM_RESTORE}
      {...props}
      {...stylex.props(focus.ring, styles.button, style)}
    />
  );
}
