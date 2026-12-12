import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { Figure } from "@heywood.dev/ui/figures/Figure";

const styles = stylex.create({ player: { display: "block", width: "100%" } });

/** A sound to play: an audio file under `/public`, with its caption. Nothing loads until Play. */
export function Listen({ src, caption }: { src: string; caption: ReactNode }) {
  return (
    <Figure caption={caption}>
      <audio {...stylex.props(styles.player)} controls preload="none" src={src} />
    </Figure>
  );
}
