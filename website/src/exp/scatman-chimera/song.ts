// What the display follows: the song's clock, and what the renderer recorded of the performers.
import type { Tracks } from "./data";
import type { TeleFile } from "./tele";

export interface Song {
  /** Seconds into the song. */
  time(): number;
  playing(): boolean;
  tracks: Tracks | undefined;
  tele: TeleFile | undefined;
}
