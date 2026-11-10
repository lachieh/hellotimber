// The arrangement, for eight CHIMERA voices and nothing else: who sings what, when, at the
// record's tempo.
// Times are seconds from the start of every stem. The stem renderer (tools/chimera-band) reads
// `PLAN`; the stage reads the same parts to caption the performers.
//
// Runs under Node's type stripping too (scripts/scatman-chimera/render.ts): no imports but
// `./plan.ts`.
import type { BeatboxPart, BeatHit, Part, SungNote, VoicePart } from "./plan.ts";

export const BPM = 136;
export const BEAT_S = 60 / BPM;
export const BAR_S = 4 * BEAT_S;
/** Silence before bar 0: room for the first breath. */
export const LEAD_IN_S = 0.6;
export const BARS = 46;

/** When `beat` (0-3, fractions for the notes between; past 4 runs into the next bar) of `bar` falls. */
export function at(bar: number, beat = 0): number {
  return LEAD_IN_S + (bar * 4 + beat) * BEAT_S;
}

/** The length of every stem: the last bar, and its tail. */
export const DURATION_S = at(BARS) + 1;

export type SectionId = "intro" | "call" | "riff" | "hook1" | "anatomy" | "trade" | "hook2" | "tag";

export interface Section {
  readonly id: SectionId;
  readonly bar: number;
  readonly bars: number;
}

export const SECTIONS: readonly Section[] = [
  { id: "intro", bar: 0, bars: 3 },
  { id: "call", bar: 3, bars: 1 },
  { id: "riff", bar: 4, bars: 8 },
  { id: "hook1", bar: 12, bars: 8 },
  { id: "anatomy", bar: 20, bars: 8 },
  { id: "trade", bar: 28, bars: 8 },
  { id: "hook2", bar: 36, bars: 8 },
  { id: "tag", bar: 44, bars: 2 },
];

const start = (id: SectionId) => SECTIONS.find((s) => s.id === id)!.bar;
const INTRO = start("intro");
const CALL = start("call");
const RIFF = start("riff");
const HOOK_1 = start("hook1");
const ANATOMY = start("anatomy");
const TRADE = start("trade");
const HOOK_2 = start("hook2");
const TAG = start("tag");

/** The section sounding at `t`. */
export function sectionAt(t: number): Section {
  const bar = Math.floor((t - LEAD_IN_S) / BAR_S);
  let section = SECTIONS[0]!;
  for (const s of SECTIONS) if (bar >= s.bar) section = s;
  return section;
}

// ---------------------------------------------------------------- notes

const NOTE_NAMES: Readonly<Record<string, number>> = {
  C: 0,
  Db: 1,
  D: 2,
  Eb: 3,
  E: 4,
  F: 5,
  Gb: 6,
  G: 7,
  Ab: 8,
  A: 9,
  Bb: 10,
  B: 11,
};

/** `Ab3` → 56. */
export function midi(name: string): number {
  const match = /^([A-G]b?)(\d)$/.exec(name);
  const pitch = match === null ? undefined : NOTE_NAMES[match[1]!];
  if (match === null || pitch === undefined) throw new Error(`"${name}" is not a note.`);
  return (Number(match[2]) + 1) * 12 + pitch;
}

/** A sung note in a bar: its beat, pitch, syllable (IPA) and its spelling. */
type Sung = readonly [beat: number, pitch: string, ipa: string, text: string];

/** One breath in `bar`: each note held to the next, the last for `tail` beats. */
function phrase(bar: number, notes: readonly Sung[], tail: number): SungNote[] {
  return notes.map(([beat, pitch, ipa, text], i) => {
    const next = notes[i + 1];
    return {
      t: at(bar, beat),
      dur: (next === undefined ? tail : next[0] - beat) * BEAT_S,
      midi: midi(pitch),
      ipa,
      text,
    };
  });
}

/** The harmony loops every four bars from the riff's first: D♭, F minor, E♭, E♭. */
const ROOTS = ["Db", "F", "Eb", "Eb"] as const;
const loopBar = (bar: number) => (((bar - RIFF) % 4) + 4) % 4;

// ---------------------------------------------------------------- the figure

/** The record's scat figure, two bars on one note: its rhythm as the reference has it, with the
 *  syllables the choir sings it on against the riff. */
const FIGURE: readonly (readonly [beat: number, ipa: string, text: string])[] = [
  [0, "bɑ", "ba"],
  [0.25, "dɑ", "da"],
  [0.5, "bɑ", "ba"],
  [0.75, "dɑ", "da"],
  [1, "bɑp", "bop"],
  [1.5, "bɑp", "bop"],
  [2, "bɑ", "ba"],
  [2.25, "dɑ", "da"],
  [2.75, "bɑp", "bop"],
  [5.5, "bɑp", "bop"],
  [6, "bɑ", "ba"],
  [6.25, "dɑ", "da"],
  [6.75, "bɑp", "bop"],
];
/** The figure's breaths: one for its first bar, one for its second. */
const FIGURE_BREATHS = [0, 9, FIGURE.length];

// ---------------------------------------------------------------- the opening

/** A syllable of the opening scat: when its vowel starts (seconds after the downbeat of the
 *  song's first bar), its pitch, the syllable and its spelling. */
type Scatted = readonly [s: number, pitch: string, ipa: string, text: string];

/**
 * The record's opening scat, alone and in one breath: three bars at ten syllables a second, and
 * in places twice that, which is faster than this voice can move its mouth. Every pulse of the
 * record's voice is a syllable here all the same.
 *
 * It is transcribed from the record by measurement: each syllable's time and pitch are read off
 * it, and so is its vowel's colour (open or close, front or back). The consonants are the ones
 * the lyric sheets hear ("skap-badabadabadoo-belidab…": b, d and l), placed by how the sound dips
 * between vowels (a silence is a stop, a soft dip an l) and alternating lips and tongue, which is
 * also what the voice articulates fastest.
 *
 * It falls from G4 through F4 and E4 in its first bar, chants on C4 for most of the other two,
 * steps down through B♭3 and A3, and drops to a spoken F2 for its last two syllables.
 */
const OPENING: readonly Scatted[] = [
  [0.125, "G4", "skæp", "skap"],
  [0.305, "Gb4", "bɑ", "ba"],
  [0.415, "G4", "dɑ", "da"],
  [0.54, "G4", "bɑ", "ba"],
  [0.655, "Gb4", "dɑ", "da"],
  [0.775, "G4", "bɑ", "ba"],
  [0.89, "E4", "du", "doo"],
  [0.975, "E4", "bɛ", "be"],
  [1.035, "F4", "li", "li"],
  [1.1, "F4", "dɑb", "dab"],
  [1.26, "F4", "bʌ", "buh"],
  [1.335, "F4", "lɛ", "leh"],
  [1.445, "E4", "di", "dee"],
  [1.56, "E4", "jɔ", "yo"],
  [1.65, "Eb4", "bɑ", "ba"],
  [1.775, "E4", "dɑb", "dab"],
  [1.925, "D4", "blɑ", "bla"],
  [2.005, "C4", "dɑ", "da"],
  [2.08, "C4", "bɛ", "be"],
  [2.135, "C4", "lɑ", "la"],
  [2.195, "B3", "bɑ", "ba"],
  [2.32, "C4", "bɑb", "bab"],
  // The chant.
  [2.42, "C4", "dɑ", "da"],
  [2.53, "C4", "bʌ", "buh"],
  [2.6, "C4", "lɛ", "leh"],
  [2.675, "B3", "bɪ", "bi"],
  [2.735, "C4", "li", "li"],
  [2.79, "C4", "bɛ", "be"],
  [2.865, "C4", "dɛ", "de"],
  [2.995, "C4", "bʌ", "buh"],
  [3.09, "C4", "lɛ", "leh"],
  [3.175, "C4", "bæ", "ba"],
  [3.26, "C4", "dʌ", "duh"],
  [3.34, "C4", "bɪ", "bi"],
  [3.45, "C4", "lɪ", "li"],
  [3.555, "C4", "bɑ", "ba"],
  [3.62, "C4", "lɛ", "leh"],
  [3.725, "C4", "bʌ", "buh"],
  [3.815, "B3", "dʌ", "duh"],
  [3.895, "C4", "bɛ", "be"],
  [3.94, "C4", "dæ", "da"],
  [4.07, "C4", "bʌ", "buh"],
  [4.155, "C4", "dʌ", "duh"],
  [4.265, "B3", "bɑ", "ba"],
  [4.325, "C4", "lɑ", "la"],
  [4.385, "C4", "bæ", "ba"],
  // The way down.
  [4.48, "Bb3", "du", "doo"],
  [4.595, "Bb3", "bɛ", "be"],
  [4.71, "A3", "li", "li"],
  [4.81, "Bb3", "do", "do"],
  [4.925, "Ab3", "bɛ", "be"],
  [5.025, "F2", "lo", "lo"],
  [5.14, "F2", "bo", "bo"],
];

/** The opening, one breath from the song's first bar: each syllable lasts to the next, the last
 *  to the bar the title is sung in. */
function opening(): SungNote[] {
  return OPENING.map(([s, pitch, ipa, text], i) => {
    const next = OPENING[i + 1];
    const t = at(INTRO) + s;
    const end = next === undefined ? at(CALL) : at(INTRO) + next[0];
    return { t, dur: end - t, midi: midi(pitch), ipa, text };
  });
}

/** The title as the record first has it, alone after the scat, an octave above the rest of the
 *  lead: it starts a semitone under its note and holds "man" up to the band's entry. */
const THE_FIRST_TITLE: readonly Sung[] = [
  [1.08, "E4", "aɪm", "I'm"],
  [1.63, "F4", "ðə", "the"],
  [2.1, "Ab4", "skæt", "Scat"],
  [3, "F4", "mæn", "man"],
];

// ---------------------------------------------------------------- lead

/** Five sixteenths on the tonic running into the bar, and the held note they land on. */
const PICKUP: readonly Sung[] = [
  [2.75, "F3", "bɑ", "ba"],
  [3, "F3", "dɑ", "da"],
  [3.25, "F3", "bɑ", "ba"],
  [3.5, "F3", "dɑ", "da"],
  [3.75, "F3", "bɑ", "ba"],
  [4, "Ab3", "bi", "bee"],
];

/** The answer: down from the third to `low`, by way of `via`. */
function answer(via: string, low?: string): Sung[] {
  const notes: Sung[] = [
    [1, "G3", "bɑp", "bop"],
    [1.5, "Ab3", "bɑ", "ba"],
    [2, "G3", "bɑ", "ba"],
    [2.25, via, "dɑ", "da"],
  ];
  if (low !== undefined) notes.push([2.75, low, "boʊp", "bope"]);
  return notes;
}

/** The title, from the third beat of a bar into the next. */
const I_AM_THE_SCATMAN: readonly Sung[] = [
  [3, "F3", "aɪm", "I'm"],
  [3.5, "F3", "ðə", "the"],
  [4, "Ab3", "skæt", "Scat"],
  [5, "F3", "mæn", "man"],
];

/** The eight-bar hook from `bar`; `last` replaces its last bar's answer. */
function hook(bar: number, last?: SungNote[]): SungNote[][] {
  const half = (h: number): SungNote[][] => [
    phrase(h, answer("F3", "C3"), 0.6),
    phrase(h + 1, answer("F3", "C3"), 0.6),
    phrase(h + 2, [[0, "Ab3", "bi", "bee"]], 0.8),
    phrase(h + 2, answer("Eb3", "Bb2"), 0.6),
  ];
  return [
    phrase(bar - 1, PICKUP, 0.8),
    ...half(bar),
    // The first half's last bar runs straight into the second's pickup, in one breath.
    phrase(bar + 3, [...answer("F3"), ...PICKUP], 0.8),
    ...half(bar + 4),
    last ?? phrase(bar + 7, answer("Eb3", "Bb2"), 0.6),
  ];
}

/**
 * The roll call: the voice names a part of itself on the first beat of a bar, and that part
 * answers on the third (the answers are in the parts that make them).
 */
export const ROLL_CALL: readonly (readonly [ipa: string, text: string])[] = [
  ["lʌŋz", "lungs"],
  ["foʊldz", "folds"],
  ["tʌŋ", "tongue"],
  ["lɪps", "lips"],
  ["noʊz", "nose"],
  ["tiθ", "teeth"],
  ["θɹoʊt", "throat"],
];

/** The lead's side of the trade, by bar of the section: four one-bar scat lines. */
const TRADE_LINES: readonly (readonly [bar: number, notes: readonly Sung[], tail: number])[] = [
  [
    0,
    [
      [0, "Ab3", "ski", "ski"],
      [0.25, "Ab3", "bi", "bee"],
      [0.5, "F3", "di", "dee"],
      [0.75, "Ab3", "bi", "bee"],
      [1, "C4", "dɑp", "dop"],
      [2, "Bb3", "bɑ", "ba"],
      [2.5, "Ab3", "du", "doo"],
      [3, "F3", "bɑp", "bop"],
    ],
    0.6,
  ],
  [
    2,
    [
      [0, "G3", "du", "doo"],
      [0.5, "Bb3", "bi", "bee"],
      [0.75, "G3", "du", "doo"],
      [1, "Bb3", "bi", "bee"],
      [1.5, "C4", "dɑ", "da"],
      [1.75, "Bb3", "bɑ", "ba"],
      [2, "G3", "du", "doo"],
      [2.5, "Eb3", "wɑ", "wah"],
    ],
    1.2,
  ],
  [
    4,
    [
      [0, "C4", "bɑ", "ba"],
      [0.25, "Bb3", "dɑ", "da"],
      [0.5, "Ab3", "bɑ", "ba"],
      [0.75, "F3", "dɑ", "da"],
      [1, "Ab3", "bi", "bee"],
      [1.5, "F3", "bɑp", "bop"],
      [2.5, "Ab3", "ʃu", "shoo"],
      [2.75, "Ab3", "bi", "bee"],
      [3, "F3", "du", "doo"],
      [3.5, "C3", "wɑp", "wop"],
    ],
    0.45,
  ],
  [
    6,
    [
      [0, "Eb3", "skɑ", "ska"],
      [0.5, "G3", "bi", "bee"],
      [1, "Bb3", "dɑ", "da"],
      [1.5, "G3", "bi", "bee"],
      [2, "Bb3", "du", "doo"],
      [2.5, "C4", "wɑ", "wah"],
      [4, "Bb3", "dɑp", "dop"],
    ],
    0.5,
  ],
];

const LEAD: VoicePart = {
  kind: "voice",
  id: "lead",
  body: "male",
  vibrato: 15,
  source: { roughness: 0.25 },
  phrases: [
    // Alone, before anything else: the record's opening scat, then the title.
    opening(),
    phrase(CALL, THE_FIRST_TITLE, 1),
    phrase(RIFF + 3, I_AM_THE_SCATMAN, 1.5),
    ...hook(HOOK_1),
    ...ROLL_CALL.map(([ipa, text], i) => phrase(ANATOMY + i, [[0, "F3", ipa, text]], 1.3)),
    phrase(
      ANATOMY + 7,
      [
        [0, "F3", "ænd", "and"],
        [1, "Ab3", "fɹɛndz", "friends"],
      ],
      1.5,
    ),
    ...TRADE_LINES.map(([bar, notes, tail]) => phrase(TRADE + bar, notes, tail)),
    ...hook(HOOK_2, phrase(HOOK_2 + 7, answer("Eb3"), 0.5)),
    phrase(HOOK_2 + 7, I_AM_THE_SCATMAN, 2.5),
  ],
};

// ---------------------------------------------------------------- the riff, sung

/** The riff's rhythm in every bar, in beats: seven eighths and two sixteenths. */
const RIFF_BEATS = [0, 0.5, 1, 1.25, 1.75, 2.25, 2.75, 3.25, 3.5];
/** Its notes over D♭ and F minor, and over E♭. */
const RIFF_OVER_F = ["C5", "F4", "Ab4", "F4", "C5", "F4", "Ab4", "F4", "Ab4"];
const RIFF_OVER_E_FLAT = ["Bb4", "Eb4", "G4", "Eb4", "Bb4", "Eb4", "G4", "Eb4", "G4"];
/** The bars the riff is sung through: it rests for the roll call and the trade. */
export const RIFF_BARS: readonly (readonly [from: number, to: number])[] = [
  [RIFF, ANATOMY],
  [HOOK_2, TAG],
];

/** The riff's notes in `bar`, as `[beat, note]`. */
function riffIn(bar: number): [number, string][] {
  const notes = loopBar(bar) < 2 ? RIFF_OVER_F : RIFF_OVER_E_FLAT;
  return RIFF_BEATS.map((beat, i) => [beat, notes[i]!]);
}

function everyRiffBar<T>(play: (bar: number) => T): T[] {
  return RIFF_BARS.flatMap(([from, to]) =>
    Array.from({ length: to - from }, (_, i) => play(from + i)),
  );
}

/** A voice glides into a sixteenth and covers this much less of the leap than it was asked to
 *  (measured); the score aims that far past the note. */
const SHORT_NOTE_OVERSHOOT = 0.18;

/** A child sings the arpeggio a synth played, a bar to a breath, and answers the lead's first
 *  line in the trade. */
const RIFF_SINGER: VoicePart = {
  kind: "voice",
  id: "riff",
  body: "child",
  vibrato: 0,
  phrases: everyRiffBar((bar) => {
    const notes = phrase(
      bar,
      riffIn(bar).map(
        ([beat, note], i): Sung => [beat, note, i % 2 ? "bɑ" : "dɑ", i % 2 ? "ba" : "da"],
      ),
      0.35,
    );
    return notes.map((note, i) => {
      const before = notes[i - 1];
      const short = note.dur < BEAT_S * 0.3;
      if (before === undefined || !short) return note;
      return { ...note, bend: SHORT_NOTE_OVERSHOOT * (note.midi - before.midi) };
    });
  }).concat([
    // The trade's first answer: the lead's line back at it, an octave up.
    phrase(TRADE + 1, TRADE_LINES[0]![1], 0.6).map((note) => ({ ...note, midi: note.midi + 12 })),
  ]),
};

// ---------------------------------------------------------------- choir

const CHOIR = [
  { id: "choir1", body: "female", vowel: "ɑ", text: "aah" },
  { id: "choir2", body: "child", vowel: "u", text: "ooh" },
  { id: "choir3", body: "female", vowel: "ɑ", text: "aah" },
] as const;

/** The figure's note over D♭ and F minor, and over E♭, per voice; the third rests. */
const FIGURE_NOTES: readonly (readonly [string, string] | undefined)[] = [
  ["Ab4", "G4"],
  ["F4", "Eb4"],
  undefined,
];
/** Each voice's pad note over D♭ and F minor (two bars), then over E♭ (two bars). */
const PAD_NOTES = [
  ["Ab4", "Bb4"],
  ["F4", "G4"],
  ["Db4", "Eb4"],
] as const;
/** The lead's second trade line as the choir answers it: an octave up, a third under that, and
 *  the chord's roots. */
const TRADE_HARMONY = [
  ["G4", "Bb4", "G4", "Bb4", "C5", "Bb4", "G4", "Eb4"],
  ["Eb4", "G4", "Eb4", "G4", "Ab4", "G4", "Eb4", "C4"],
  ["Bb3", "Eb4", "Bb3", "Eb4", "Eb4", "Eb4", "Bb3", "G3"],
] as const;
/** The choir's answer to "folds": F minor. */
const FOLDS_NOTES = ["Ab4", "F4", "C4"] as const;
/** The tag's chord: F minor, on "I'm the", "Scat" and "man". */
const TAG_NOTES = [
  ["F4", "C5", "Ab4"],
  ["F4", "Ab4", "F4"],
  ["C4", "F4", "C4"],
] as const;

function choir(voice: number): VoicePart {
  const { id, body, vowel, text } = CHOIR[voice]!;
  const phrases: SungNote[][] = [];
  const figure = FIGURE_NOTES[voice];
  if (figure !== undefined) {
    for (let bar = RIFF; bar < HOOK_1; bar += 2) {
      const pitch = figure[loopBar(bar) < 2 ? 0 : 1];
      for (let i = 0; i < FIGURE_BREATHS.length - 1; i++) {
        const notes = FIGURE.slice(FIGURE_BREATHS[i], FIGURE_BREATHS[i + 1]);
        phrases.push(
          phrase(
            bar,
            notes.map(([beat, ipa, spelt]): Sung => [beat, pitch, ipa, spelt]),
            0.5,
          ),
        );
      }
    }
  }
  const [low, high] = PAD_NOTES[voice]!;
  for (const from of [HOOK_1, HOOK_2]) {
    for (let bar = from; bar < from + 8; bar += 4) {
      phrases.push(phrase(bar, [[0, low, vowel, text]], 7.4));
      // The last pad lets go early: the tag's pickup starts in its second bar.
      phrases.push(phrase(bar + 2, [[0, high, vowel, text]], bar + 2 === TAG - 2 ? 6 : 7.4));
    }
  }
  // "Folds": the choir, on an open vowel, is nothing but folds and a tube.
  phrases.push(phrase(ANATOMY + 1, [[2, FOLDS_NOTES[voice]!, "ɑ", "aah"]], 1.8));
  // The trade's second answer: the lead's second line, harmonised; then a chord under its last.
  const [, line] = TRADE_LINES[1]!;
  phrases.push(
    phrase(
      TRADE + 3,
      line.map(([beat, , ipa, spelt], i): Sung => [beat, TRADE_HARMONY[voice]![i]!, ipa, spelt]),
      1.2,
    ),
  );
  phrases.push(phrase(TRADE + 6, [[0, high, vowel, text]], 3.6));
  const [im, scat, man] = TAG_NOTES[voice]!;
  phrases.push(
    phrase(
      TAG - 1,
      [
        [3, im, "aɪm", "I'm"],
        [3.5, im, "ðə", "the"],
        [4, scat, "skæt", "Scat"],
        [5, man, "mæn", "man"],
      ],
      2.5,
    ),
  );
  phrases.sort((a, b) => a[0]!.t - b[0]!.t);
  return { kind: "voice", id, body, vibrato: 30, source: { breathiness: 0.35 }, phrases };
}

// ---------------------------------------------------------------- beatboxers

/** The break: everything stops after the first beat of the trade's last bar. */
const BREAK_BAR = TRADE + 7;
/** Bars whose second half is a snare fill. */
const FILL_BARS = [HOOK_1 - 1, ANATOMY - 1, TRADE - 1, TAG - 1];
/** Accented, the snare and the crash sound this much before the engine's own timing for them. */
const SNARE_NUDGE_S = 0.012;
const CRASH_NUDGE_S = 0.01;

const inAnatomy = (bar: number) => bar >= ANATOMY && bar < TRADE;

function snare(bar: number, beat: number): BeatHit {
  return { t: at(bar, beat), sound: "Pf", accent: 1.3, nudge: SNARE_NUDGE_S };
}

/** One throat for kick and snare: four on the floor, the backbeats a snare. Through the roll
 *  call it keeps only the kick. */
function drums(): BeatboxPart {
  const hits: BeatHit[] = [];
  for (let bar = RIFF; bar < TAG; bar++) {
    for (let beat = 0; beat < 4; beat++) {
      if (bar === BREAK_BAR && beat > 0) break;
      if (FILL_BARS.includes(bar) && beat >= 2) {
        hits.push(snare(bar, beat), snare(bar, beat + 0.5));
      } else if (beat % 2 === 1 && !inAnatomy(bar)) {
        hits.push(snare(bar, beat));
      } else {
        hits.push({ t: at(bar, beat), sound: "B", accent: 1.3 });
      }
    }
  }
  hits.push({ t: at(TAG), sound: "B", accent: 1.4 });
  return { kind: "beatbox", id: "drums", body: "male", hits };
}

/** Bars that open with a crash. */
const CRASH_BARS = [HOOK_1, HOOK_2];

/** Bars the second beatboxer plays alone in, as `[beat, sound]`: its answers to the roll call
 *  and to the lead's third trade line. A click or a pop needs a fifth of a second to set up, so
 *  they come an eighth apart. */
const HATS_SOLOS: Readonly<Record<number, readonly (readonly [number, string])[]>> = {
  // "Lungs": a long rush of air.
  [ANATOMY]: [[2, "kch"]],
  // "Tongue": clicks.
  [ANATOMY + 2]: [
    [2, "!"],
    [2.5, "!"],
    [3, "!"],
    [3.5, "!"],
  ],
  // "Lips": pops.
  [ANATOMY + 3]: [
    [2, "P!"],
    [2.5, "P!"],
    [3, "P!"],
    [3.5, "P!"],
  ],
  // "Teeth": the hi-hat is a tongue-tip release into a hiss against them.
  [ANATOMY + 5]: [
    [2, "t"],
    [2.25, "t"],
    [2.5, "tss"],
    [3, "t"],
    [3.25, "t"],
    [3.5, "tss"],
  ],
  // "Throat": a breath drawn in past the back of the tongue.
  [ANATOMY + 6]: [
    [2, "^K"],
    [3, "^K"],
  ],
  // The trade's third answer: hats, clicks and pops for the lead's line.
  [TRADE + 5]: [
    [0, "t"],
    [0.25, "t"],
    [0.5, "t"],
    [1, "!"],
    [1.5, "!"],
    [2.5, "t"],
    [3, "P!"],
    [3.5, "P!"],
  ],
};

/** How long the sustained beatbox sounds may last, in beats. */
const SOUND_BEATS: Readonly<Record<string, number>> = { tss: 0.25, kch: 1.5 };

/** A second throat for the hats: sixteenths, the off-beat one left open. */
function hats(): BeatboxPart {
  const hits: BeatHit[] = [];
  for (let bar = RIFF; bar < TAG; bar++) {
    const solo = HATS_SOLOS[bar];
    if (solo !== undefined || inAnatomy(bar)) {
      for (const [beat, sound] of solo ?? []) {
        const beats = SOUND_BEATS[sound];
        hits.push({
          t: at(bar, beat),
          sound,
          ...(beats === undefined ? {} : { len: beats * BEAT_S }),
        });
      }
      continue;
    }
    for (let beat = 0; beat < 4; beat++) {
      if (bar === BREAK_BAR && beat > 0) break;
      const crash = beat === 0 && CRASH_BARS.includes(bar);
      hits.push(
        crash
          ? { t: at(bar, beat), sound: "kch", len: BEAT_S / 2, nudge: CRASH_NUDGE_S }
          : { t: at(bar, beat), sound: "t" },
      );
      if (!crash) hits.push({ t: at(bar, beat + 0.25), sound: "t" });
      hits.push({ t: at(bar, beat + 0.5), sound: "tss", len: BEAT_S / 4 });
      hits.push({ t: at(bar, beat + 0.75), sound: "t" });
    }
  }
  hits.push({ t: at(TAG), sound: "kch", len: BEAT_S, nudge: CRASH_NUDGE_S });
  return { kind: "beatbox", id: "hats", body: "female", hits };
}

/** The bassline's rhythm in every bar, in beats. */
const BASS_BEATS = [0, 0.75, 1.5, 2.25, 3, 3.5];

/** A third throat hums the bassline; in the roll call it is the nose. */
function bass(): BeatboxPart {
  const hits: BeatHit[] = [];
  const hum = (bar: number, beat: number, note: string, beats: number): BeatHit => ({
    t: at(bar, beat),
    sound: "m",
    note: midi(note),
    // One throat: a hum has to end before the next starts, so each takes two thirds of its gap.
    len: BEAT_S * beats * 0.67,
  });
  for (let bar = RIFF; bar < TAG; bar++) {
    if (inAnatomy(bar)) continue;
    for (const [i, beat] of BASS_BEATS.entries()) {
      if (bar === BREAK_BAR && beat > 0) break;
      // The loop's last note walks back up to F.
      const last = loopBar(bar) === 3 && i === BASS_BEATS.length - 1;
      hits.push(
        hum(bar, beat, `${last ? "F" : ROOTS[loopBar(bar)]!}2`, (BASS_BEATS[i + 1] ?? 4) - beat),
      );
    }
  }
  // "Nose": a hum is the voice with the mouth shut, out through the nose.
  hits.push(hum(ANATOMY + 4, 2, "F2", 0.5), hum(ANATOMY + 4, 2.5, "Ab2", 0.5));
  hits.push(hum(ANATOMY + 4, 3, "C3", 1));
  hits.push(hum(TAG, 0, "F2", 2));
  hits.sort((a, b) => a.t - b.t);
  return { kind: "beatbox", id: "bass", body: "male", hits };
}

// ---------------------------------------------------------------- the band

export const PARTS: readonly Part[] = [
  LEAD,
  RIFF_SINGER,
  choir(0),
  choir(1),
  choir(2),
  drums(),
  hats(),
  bass(),
];

/** What tools/chimera-band renders. */
export const PLAN = { duration: DURATION_S, parts: PARTS };

/** Where each stem sits in the mix: the gain on the engine's own level, and pan -1 (left) to 1.
 *  (Not relative to a stem's peak: one loud click would turn a whole part down.) */
export const MIX: Readonly<Record<string, { readonly gain: number; readonly pan: number }>> = {
  lead: { gain: 1.33, pan: 0 },
  riff: { gain: 0.5, pan: 0.3 },
  choir1: { gain: 0.27, pan: -0.55 },
  choir2: { gain: 0.4, pan: 0.55 },
  choir3: { gain: 0.24, pan: 0 },
  drums: { gain: 2.5, pan: 0 },
  hats: { gain: 3.2, pan: 0.3 },
  bass: { gain: 6.4, pan: -0.1 },
};

/** A stretch of the song with only some of the band, to listen to on its own. */
export interface Solo {
  readonly parts: readonly string[];
  /** Bars it runs from and to. */
  readonly from: number;
  readonly to: number;
}

const EVERYONE = PARTS.map((part) => part.id);

export const SOLOS: Readonly<Record<string, Solo>> = {
  riff: { parts: ["riff"], from: RIFF, to: RIFF + 4 },
  anatomy: { parts: EVERYONE, from: ANATOMY, to: TRADE },
  trade: { parts: EVERYONE, from: TRADE, to: HOOK_2 },
};
