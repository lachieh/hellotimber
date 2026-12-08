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

/** What a listener has asked the display for. */
export interface Staging {
  /** A layout to hold the display on (the display's own ids), or anything else to follow the
   *  song's arrangement. */
  readonly layout: string;
  /** The performers switched on, the most prominent first: the others are not shown. */
  readonly on: readonly string[];
}
