import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { useId, type ReactNode } from "react";
import { color, page } from "@hellotimber/instrument-ui/tokens.stylex";
import { callout } from "./Reading.stylex";
import { ProseBody } from "./Prose";

const styles = stylex.create({
  // An alert is framed by the technical drawing's corner marks, with no rules between them.
  callout: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "0.375rem",
    marginBlock: "0.75rem",
    marginInline: 0,
    paddingTop: "1.125rem",
    paddingInline: "1.5rem",
    paddingBottom: "1.25rem",
    backgroundImage: `linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink}), linear-gradient(${color.ink}, ${color.ink})`,
    backgroundPosition: callout.corners,
    backgroundSize:
      "0.625rem 1px, 1px 0.625rem, 0.625rem 1px, 1px 0.625rem, 0.625rem 1px, 1px 0.625rem, 0.625rem 1px, 1px 0.625rem",
    backgroundRepeat: "no-repeat",
  },
  warning: {
    backgroundImage: `linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal}), linear-gradient(${color.signal}, ${color.signal})`,
  },
  title: { color: color.ink, fontSize: "0.9375rem", fontWeight: 600, lineHeight: 1.35 },
  body: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "0.75rem",
    minWidth: 0,
    fontSize: "0.9375rem",
    lineHeight: 1.55,
  },
  // The TL;DR closes the header: heavier ink above, an ink rule under, and a reversed label.
  tldr: {
    gap: "0.625rem",
    backgroundImage: "none",
    backgroundPosition: "0% 0%",
    backgroundSize: "auto",
    backgroundRepeat: "repeat",
    marginTop: 0,
    marginBottom: "1.5rem",
    marginInline: 0,
    paddingTop: "0.875rem",
    paddingInline: 0,
    paddingBottom: "1.125rem",
    borderTopWidth: 2,
    borderTopStyle: "solid",
    borderTopColor: color.ink,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: color.ink,
  },
  tldrTitle: {
    justifySelf: "start",
    paddingBlock: "0.0625rem",
    paddingInline: "0.375rem",
    borderRadius: 2,
    backgroundColor: color.ink,
    color: color.paper,
    fontSize: page.label,
  },
  abbr: { textDecorationLine: "none" },
  gist: { fontSize: "1.1875rem", fontWeight: 500, lineHeight: 1.5, textWrap: "pretty" },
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
