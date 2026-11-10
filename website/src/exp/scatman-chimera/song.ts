// What the display follows: the song's clock, and what the renderer recorded of the performers.
import type { Tracks } from "./data";
import type { TeleFile } from "./tele";

export interface Song {
  /** Seconds into the song. */
  time(): number;
  playing(): boolean;
  /** Counts the jumps in time: a head drops its motion's history when it changes. */
  epoch(): number;
  tracks: Tracks | undefined;
  tele: TeleFile | undefined;
}
