import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { color } from "@heywood.dev/ui/tokens/color.stylex";
import { focus } from "@heywood.dev/ui/tokens/focus";
import { rhythm } from "@heywood.dev/ui/tokens/rhythm.stylex";

const styles = stylex.create({
  prompt: {
    marginBlock: rhythm.three,
    borderLeftWidth: 1,
    borderLeftStyle: "solid",
    borderLeftColor: color.ink,
    paddingLeft: rhythm.three,
  },
  summary: { cursor: "pointer", lineHeight: rhythm.seven, fontWeight: 600 },
});

export function FollowUp({ children }: { children: ReactNode }) {
  return (
    <details {...stylex.props(styles.prompt)}>
      <summary {...stylex.props(focus.ring, styles.summary)}>Dan's follow-up question</summary>
      {children}
    </details>
  );
}
