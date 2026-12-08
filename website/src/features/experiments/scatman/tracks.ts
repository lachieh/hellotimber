// The performers' recorded motion (public/exp/scatman/tracks.json, written by the stem renderer):
// per CHIMERA voice, its articulators and level, one value per frame.

interface TrackData {
  readonly min: number;
  readonly max: number;
  /** One byte per frame, base64: the value's place between `min` and `max`. */
  readonly data: string;
}

export interface TracksFile {
  /** Frames per second. */
  readonly rate: number;
  readonly frames: number;
  readonly parts: Readonly<Record<string, Readonly<Record<string, TrackData>>>>;
}

interface Track {
  readonly min: number;
  readonly max: number;
  readonly bytes: Uint8Array;
}

export class Tracks {
  readonly rate: number;
  readonly #parts = new Map<string, Map<string, Track>>();

  constructor(file: TracksFile) {
    this.rate = file.rate;
    for (const [part, channels] of Object.entries(file.parts)) {
      const tracks = new Map<string, Track>();
      for (const [name, { min, max, data }] of Object.entries(channels)) {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        tracks.set(name, { min, max, bytes });
      }
      this.#parts.set(part, tracks);
    }
  }

  /** A channel at `t` seconds, 0 (its lowest in the song) to 1 (its highest); 0 if absent. */
  unit(part: string, channel: string, t: number): number {
    const track = this.#parts.get(part)?.get(channel);
    if (track === undefined || track.bytes.length === 0) return 0;
    const at = Math.min(Math.max(t * this.rate, 0), track.bytes.length - 1);
    const i = Math.floor(at);
    const a = track.bytes[i]!;
    const b = track.bytes[Math.min(i + 1, track.bytes.length - 1)]!;
    return (a + (b - a) * (at - i)) / 255;
  }

  /** A channel at `t` in the engine's own units; 0 if absent. */
  value(part: string, channel: string, t: number): number {
    const track = this.#parts.get(part)?.get(channel);
    if (track === undefined) return 0;
    return track.min + (track.max - track.min) * this.unit(part, channel, t);
  }

  /** A channel's highest value in the song, in the engine's units; 1 if absent. */
  max(part: string, channel: string): number {
    return this.#parts.get(part)?.get(channel)?.max ?? 1;
  }

  /** A part's loudest `level` (0-1) in the `span` seconds up to `t`: whether it is sounding. */
  recentLevel(part: string, t: number, span = 0.12): number {
    // Both ends, and every frame between them: a peak is always on a frame.
    let top = Math.max(this.unit(part, "level", t - span), this.unit(part, "level", t));
    const last = Math.floor(t * this.rate);
    for (let frame = Math.ceil((t - span) * this.rate); frame <= last; frame++) {
      top = Math.max(top, this.unit(part, "level", frame / this.rate));
    }
    return top;
  }
}
