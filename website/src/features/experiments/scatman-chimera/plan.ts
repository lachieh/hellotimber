// What tools/chimera-band renders (the parts of its plan format this song uses), and what the
// stem renderer (scripts/scatman-chimera/render.ts) and the page agree on.
//
// Runs under Node's type stripping too: no imports.

export interface SungNote {
  /** When the vowel lands. */
  readonly t: number;
  /** Its length; the renderer holds every note but a phrase's last until the next. */
  readonly dur: number;
  readonly midi: number;
  /** One syllable in IPA; "~" holds the previous vowel. */
  readonly ipa: string;
  /** The syllable in ordinary spelling. */
  readonly text: string;
  /** Semitones off `midi` to aim at: a voice glides into a short note and stops short of it. */
  readonly bend?: number;
}

export interface VoicePart {
  readonly kind: "voice";
  readonly id: string;
  readonly body: "male" | "female" | "child";
  /** Cents of vibrato on held vowels. */
  readonly vibrato: number;
  /** The voice's source over the engine's singing defaults. */
  readonly source?: Readonly<Record<string, number>>;
  /** Each phrase is one breath, sung legato. */
  readonly phrases: readonly (readonly SungNote[])[];
}

export interface BeatHit {
  readonly t: number;
  /** A beatbox symbol: B kick, Pf snare, t hat, tss open hat, kch crash, ! click, P! lip pop,
   *  ^K inward snare, m hum. */
  readonly sound: string;
  readonly len?: number;
  /** A hum's MIDI note. */
  readonly note?: number;
  readonly accent?: number;
  /** Seconds later than the engine would place it, where its own timing is off at this accent. */
  readonly nudge?: number;
}

export interface BeatboxPart {
  readonly kind: "beatbox";
  readonly id: string;
  readonly body: "male" | "female" | "child";
  readonly hits: readonly BeatHit[];
}

export type Part = VoicePart | BeatboxPart;

/** The track the page reads, of all the renderer records: how loud a performer is. */
export const TRACK_CHANNELS: readonly string[] = ["level"];

/**
 * A fingerprint of the plan the stems were rendered from (FNV-1a, 64 bits as hex): the test that
 * compares it with the score's tells stale audio from fresh.
 */
export function planHash(plan: string): string {
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < plan.length; i++) {
    hash ^= BigInt(plan.charCodeAt(i));
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, "0");
}
