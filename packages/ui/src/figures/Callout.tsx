import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { useId, type ReactNode } from "react";
import { rhythm } from "../tokens/rhythm.stylex";
import { type as typography } from "../tokens/font.stylex";
import { color } from "../tokens/color.stylex";
import { callout } from "../layout/Reading.stylex";
import { ProseBody } from "../layout/Prose";

const styles = stylex.create({
  // An alert is framed by the technical drawing's corner marks, with no rules between them.
  callout: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: rhythm.step,
    marginBlock: rhythm.two,
    marginInline: 0,
    paddingBlock: rhythm.three,
    paddingInline: rhythm.four,
    backgroundImage: `linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink})`,
    backgroundPosition: callout.corners,
    backgroundSize:
      "0.625rem 1px, 1px 0.625rem, 0.625rem 1px, 1px 0.625rem, 0.625rem 1px, 1px 0.625rem, 0.625rem 1px, 1px 0.625rem",
    backgroundRepeat: "no-repeat",
  },
  warning: {
    backgroundImage: `linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal})`,
  },
  title: { color: color.ink, fontSize: typography.body, fontWeight: 600, lineHeight: rhythm.four },
  body: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: rhythm.two,
    minWidth: 0,
    fontSize: typography.body,
    lineHeight: rhythm.four,
  },
  tldr: {
    gap: rhythm.two,
    backgroundImage: "none",
    backgroundPosition: "0% 0%",
    backgroundSize: "auto",
    backgroundRepeat: "repeat",
    marginTop: 0,
    marginBottom: rhythm.four,
    marginInline: 0,
    paddingBlock: rhythm.three,
    paddingInline: 0,
    // Borders, not inset shadows: a border snaps to whole device pixels wherever the box lands.
    borderBlockWidth: 1,
    borderBlockStyle: "solid",
    borderBlockColor: color.hairline,
  },
  tldrTitle: {
    justifySelf: "start",
    lineHeight: rhythm.three,
    paddingInline: "0.375rem",
    borderRadius: 2,
    backgroundColor: color.ink,
    color: color.paper,
    fontSize: typography.label,
  },
  abbr: { textDecorationLine: "none" },
  gist: {
    fontSize: typography.standfirst,
    fontWeight: 500,
    lineHeight: rhythm.five,
  },
});

type CalloutKind = "tldr" | "note" | "tip" | "important" | "warning" | "caution";

/** A post's gist, or a GitHub alert with its kind above the text. */
export function Callout({
  children,
  kind,
  title,
  style,
}: {
  children: ReactNode;
  kind: CalloutKind;
  title: string;
  style?: StyleXStyles;
}) {
  const id = useId();
  const tldr = kind === "tldr";
  return (
    <aside
      data-kind={kind}
      aria-labelledby={tldr ? id : undefined}
      aria-label={tldr ? undefined : title}
      {...stylex.props(
        styles.callout,
        (kind === "warning" || kind === "caution") && styles.warning,
        tldr && styles.tldr,
        style,
      )}
    >
      <p id={tldr ? id : undefined} {...stylex.props(styles.title, tldr && styles.tldrTitle)}>
        {tldr && title === "TL;DR" ? (
          <abbr title="Too long; didn't read" {...stylex.props(styles.abbr)}>
            TL;DR
          </abbr>
        ) : (
          title
        )}
      </p>
      <div {...stylex.props(styles.body, tldr && styles.gist)}>
        <ProseBody>{children}</ProseBody>
      </div>
    </aside>
  );
}

export function Tldr({
  children,
  title = "TL;DR",
  style,
}: {
  children: ReactNode;
  title?: string;
  style?: StyleXStyles;
}) {
  return (
    <Callout kind="tldr" title={title} style={style}>
      {children}
    </Callout>
  );
}
