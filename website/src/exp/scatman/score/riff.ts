// The riff, as a Nokia 3310 plays it: a Composer tone at the firmware's own note periods. The
// phone is the band's clock: every other part is timed to the bar this tone comes out at.
//
// Runs under Node's type stripping too (the stem renderer reads the score): imports only
// import-free generated data and siblings, with `.ts` extensions.
import { COMPOSER_DATA } from "@hellotimber/nokia-kit/ui/resources/generated/composer";

/**
 * The Composer's Tempo setting. The song is 136 BPM and the Tempo list has no 136; at 125 the
 * firmware's rounded periods (an eighth 29 timer units, a sixteenth 14) make a bar of this riff
 * 231 units, 134.1 BPM, the nearest the phone gets.
 */
export const RIFF_TEMPO = 125;

/** One bar over D♭ and F minor, one over E♭: seven eighths and two sixteenths each. */
const BAR_F = "8c2 8f1 16#g1 8f1 8c2 8f1 8#g1 16f1 8#g1";
const BAR_E_FLAT = "8#a1 8#d1 16g1 8#d1 8#a1 8#d1 8g1 16#d1 8g1";

/** The tone as typed into the Composer: four bars, 36 of its 50 notes. */
export const RIFF_NOTATION = [BAR_F, BAR_F, BAR_E_FLAT, BAR_E_FLAT].join(" ");

/** The keys that enter a note in the Composer: 1-7 are c-b. */
const NOTE_KEYS = { c: "1", d: "2", e: "3", f: "4", g: "5", a: "6", b: "7" } as const;
type NoteName = keyof typeof NOTE_KEYS;
const SEMITONES: Readonly<Record<NoteName, number>> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

export interface RiffNote {
  /** Its Composer notation (`16#g1`). */
  readonly token: string;
  /** Start, sounding end and end, in ms from the tone's start, as the firmware rounds them. */
  readonly startMs: number;
  readonly offMs: number;
  readonly endMs: number;
  /** The buzzer's frequency for it. */
  readonly hz: number;
  /** The key that enters it. */
  readonly key: (typeof NOTE_KEYS)[NoteName];
  readonly sharp: boolean;
}

const TOKEN = /^(4|8|16)(\.?)(#?)([a-g])([1-3])$/;

function riffNotes(): { notes: RiffNote[]; units: number } {
  const periods = COMPOSER_DATA.periods[String(RIFF_TEMPO)];
  if (periods === undefined) throw new Error(`The Composer has no tempo ${RIFF_TEMPO}.`);
  const { unitMs, gapUnits } = COMPOSER_DATA;
  let units = 0;
  const notes = RIFF_NOTATION.split(" ").map((token): RiffNote => {
    const match = TOKEN.exec(token);
    if (match === null) throw new Error(`"${token}" is not a riff note.`);
    const [, value, dot, sharp, name, octave] = match as unknown as [
      string,
      string,
      string,
      string,
      NoteName,
      string,
    ];
    const period = periods[value]![dot === "." ? "dotted" : "plain"];
    const pitch = (Number(octave) - 1) * 12 + SEMITONES[name] + (sharp === "#" ? 1 : 0);
    const startMs = Math.round(units * unitMs);
    units += period;
    return {
      token,
      startMs,
      // A note sounds for its period less the firmware's gap.
      offMs: Math.max(startMs + 1, Math.round((units - gapUnits) * unitMs)),
      endMs: Math.round(units * unitMs),
      hz: COMPOSER_DATA.pitches[pitch]!,
      key: NOTE_KEYS[name],
      sharp: sharp === "#",
    };
  });
  return { notes, units };
}

const riff = riffNotes();

/** The tone's notes, in order. */
export const RIFF_NOTES: readonly RiffNote[] = riff.notes;
/** Bars in one pass of the tone. */
export const RIFF_BARS = 4;
/** One pass of the tone, in seconds (unrounded: the band's clock). */
export const RIFF_S = (riff.units * COMPOSER_DATA.unitMs) / 1000;
