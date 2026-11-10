import type { ReactNode } from "react";
import { Figure } from "./parts";

/** A sound to play: an audio file under `/public`, with its caption. Nothing loads until Play. */
export function Listen({ src, caption }: { src: string; caption: ReactNode }) {
  return (
    <Figure kind="audio" caption={caption}>
      <audio className="fig-audio" controls preload="none" src={src} />
    </Figure>
  );
}
