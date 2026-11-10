// The arrangement: who sings what, when. Times are seconds from the start of every stem; the
// bar is the phone's (riff.ts). The stem renderer (tools/chimera-band) reads `PLAN`; the stage
// reads the same parts to move the performers.
//
// Runs under Node's type stripping too: siblings only, with `.ts` extensions.
import { RIFF_BARS, RIFF_NOTES, RIFF_S } from "./riff.ts";
import type { RiffNote } from "./riff.ts";

/** One bar: a quarter of the phone's four-bar tone. */
export const BAR_S = RIFF_S / RIFF_BARS;
export const BEAT_S = BAR_S / 4;
/** Silence before bar 0: room for the first breath. */
export const LEAD_IN_S = 0.6;
export const BARS = 34;

/** When `beat` (0-3, fractions for the notes between; past 4 runs into the next bar) of `bar` falls. */
export function at(bar: number, beat = 0): number {
  return LEAD_IN_S + (bar * 4 + beat) * BEAT_S;
}

/** The length of every stem: the last bar, and its tail. */
export const DURATION_S = at(BARS) + 1;

export interface Section {
  readonly id: "ring" | "band" | "hook1" | "trade" | "hook2" | "tag";
  readonly bar: number;
  readonly bars: number;
}

export const SECTIONS: readonly Section[] = [
  { id: "ring", bar: 0, bars: 4 },
  { id: "band", bar: 4, bars: 4 },
  { id: "hook1", bar: 8, bars: 8 },
  { id: "trade", bar: 16, bars: 8 },
  { id: "hook2", bar: 24, bars: 8 },
  { id: "tag", bar: 32, bars: 2 },
];

/** The section sounding at `t`. */
export function sectionAt(t: number): Section {
  const bar = Math.floor((t - LEAD_IN_S) / BAR_S);
  let section = SECTIONS[0]!;
  for (const s of SECTIONS) if (bar >= s.bar) section = s;
  return section;
}

// ---------------------------------------------------------------- the renderer's plan

export interface SungNote {
  /** When the vowel lands. */
  readonly t: number;
  /** Its length; the renderer holds every note but a phrase's last until the next. */
  readonly dur: number;
  readonly midi: number;
  /** One syllable in IPA; "~" holds the previous vowel. */
  readonly ipa: string;
  /** The syllable as the LCD spells it. */
  readonly text: string;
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
  /** A beatbox symbol: B kick, Pf snare, t hat, tss open hat, kch crash, m hum. */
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

export interface CreatureEvent {
  readonly t: number;
  readonly gate?: number;
  readonly params?: Readonly<Record<string, number>>;
  /** One of the creature's own calls. */
  readonly call?: string;
  readonly pitch?: number;
}

export interface CreaturePart {
  readonly kind: "creature";
  readonly id: string;
  readonly creature: "songbird" | "seal" | "alligator" | "elephant";
  readonly events: readonly CreatureEvent[];
  /** Notes the renderer measures the pitch of. */
  readonly probes: readonly { readonly t: number; readonly dur: number; readonly hz: number }[];
}

export type Part = VoicePart | BeatboxPart | CreaturePart;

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

export function hz(note: string | number): number {
  return 440 * 2 ** (((typeof note === "number" ? note : midi(note)) - 69) / 12);
}

/** A sung note in a bar: its beat, pitch, syllable (IPA) and how the LCD spells it. */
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

/** The lead's side of the trade: four one-bar scat lines over the bass and drums. */
const TRADE: readonly (readonly [bar: number, notes: readonly Sung[], tail: number])[] = [
  [
    16,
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
    18,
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
    20,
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
    22,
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
    phrase(3, I_AM_THE_SCATMAN, 1.5),
    ...hook(8),
    ...TRADE.map(([bar, notes, tail]) => phrase(bar, notes, tail)),
    ...hook(24, phrase(31, answer("Eb3"), 0.5)),
    phrase(31, I_AM_THE_SCATMAN, 2.5),
  ],
};

// ---------------------------------------------------------------- choir

/** The three singers, top down, and where the mix stands them. */
const CHOIR = [
  { id: "choir1", body: "female", vowel: "ɑ", text: "aah" },
  { id: "choir2", body: "child", vowel: "u", text: "ooh" },
  { id: "choir3", body: "female", vowel: "ɑ", text: "aah" },
] as const;

/** The band's entrance: a one-note scat figure, two bars long, the top two voices a third apart. */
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
/** The figure's breaths: it rests after its fifth sixteenth run and between the bars. */
const FIGURE_BREATHS = [0, 9, FIGURE.length];
/** The figure's note in its first two bars and its last two, per voice; the third rests. */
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
    for (const [pass, pitch] of figure.entries()) {
      for (let i = 0; i < FIGURE_BREATHS.length - 1; i++) {
        const notes = FIGURE.slice(FIGURE_BREATHS[i], FIGURE_BREATHS[i + 1]);
        phrases.push(
          phrase(
            4 + pass * 2,
            notes.map(([beat, ipa, spelt]): Sung => [beat, pitch, ipa, spelt]),
            0.5,
          ),
        );
      }
    }
  }
  const [low, high] = PAD_NOTES[voice]!;
  for (const start of [8, 24]) {
    for (let bar = start; bar < start + 8; bar += 4) {
      phrases.push(phrase(bar, [[0, low, vowel, text]], 7.4));
      // The last pad lets go early: the tag's pickup starts in its second bar.
      phrases.push(phrase(bar + 2, [[0, high, vowel, text]], bar + 2 === 30 ? 6 : 7.4));
    }
  }
  const [im, scat, man] = TAG_NOTES[voice]!;
  phrases.push(
    phrase(
      31,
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

/** The bars the rhythm section plays in full. */
const GROOVE = { from: 4, to: 32 };
/** The break: everything stops after the first beat of this bar. */
const BREAK_BAR = 23;
/** Bars whose second half is a snare fill. */
const FILL_BARS = [7, 15, 31];
/** Accented, the snare and the crash sound this much before the engine's own timing for them. */
const SNARE_NUDGE_S = 0.012;
const CRASH_NUDGE_S = 0.01;

function snare(bar: number, beat: number): BeatHit {
  return { t: at(bar, beat), sound: "Pf", accent: 1.3, nudge: SNARE_NUDGE_S };
}

/** One throat for kick and snare: four on the floor, the backbeats a snare. */
function drums(): BeatboxPart {
  const hits: BeatHit[] = [snare(3, 3), snare(3, 3.5)];
  for (let bar = GROOVE.from; bar < GROOVE.to; bar++) {
    for (let beat = 0; beat < 4; beat++) {
      if (bar === BREAK_BAR && beat > 0) break;
      if (FILL_BARS.includes(bar) && beat >= 2) {
        hits.push(snare(bar, beat), snare(bar, beat + 0.5));
      } else if (beat % 2 === 1) {
        hits.push(snare(bar, beat));
      } else {
        hits.push({ t: at(bar, beat), sound: "B", accent: 1.3 });
      }
    }
  }
  hits.push({ t: at(32), sound: "B", accent: 1.4 });
  return { kind: "beatbox", id: "drums", body: "male", hits };
}

/** Bars that open with a crash. */
const CRASH_BARS = [8, 24, 32];

/** A second throat for the hats: sixteenths, the off-beat one left open. */
function hats(): BeatboxPart {
  const hits: BeatHit[] = [];
  for (let beat = 0; beat < 8; beat += 0.5) hits.push({ t: at(2, beat), sound: "t" });
  for (let bar = GROOVE.from; bar < GROOVE.to; bar++) {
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
  hits.push({ t: at(32), sound: "kch", len: BEAT_S, nudge: CRASH_NUDGE_S });
  return { kind: "beatbox", id: "hats", body: "female", hits };
}

/** The bass's root in each bar of the four-bar loop: D♭, F, E♭, E♭. */
const ROOTS = ["Db", "F", "Eb", "Eb"] as const;
/** The bassline's rhythm in every bar, in beats. */
const BASS_BEATS = [0, 0.75, 1.5, 2.25, 3, 3.5];

/** A third throat hums the bassline. */
function bass(): BeatboxPart {
  const hits: BeatHit[] = [];
  for (let bar = GROOVE.from; bar < GROOVE.to; bar++) {
    for (const [i, beat] of BASS_BEATS.entries()) {
      if (bar === BREAK_BAR && beat > 0) break;
      // The loop's last note walks back up to F.
      const root = bar % 4 === 3 && i === BASS_BEATS.length - 1 ? "F" : ROOTS[bar % 4]!;
      // One throat: a hum has to end before the next starts, so each takes two thirds of its gap.
      const gap = (BASS_BEATS[i + 1] ?? 4) - beat;
      hits.push({ t: at(bar, beat), sound: "m", note: midi(`${root}2`), len: BEAT_S * gap * 0.67 });
    }
  }
  hits.push({ t: at(32), sound: "m", note: midi("F2"), len: BEAT_S * 2 });
  return { kind: "beatbox", id: "bass", body: "male", hits };
}

// ---------------------------------------------------------------- creatures

/** The alligator: the bass's root an octave below the hum, and a bellow before the break. */
function gator(): CreaturePart {
  const events: CreatureEvent[] = [];
  const probes: CreaturePart["probes"][number][] = [];
  // Its chaos at zero is the one setting it holds a pitch at.
  const drone = { chaos: 0, mouth: 0.1 };
  const bellowBar = 22;
  for (let bar = GROOVE.from; bar < GROOVE.to; bar++) {
    if (bar === bellowBar || bar === BREAK_BAR) continue;
    const pitch = hz(`${ROOTS[bar % 4]!}1`);
    const first = bar === GROOVE.from || bar === BREAK_BAR + 1;
    events.push({ t: at(bar) - 0.05, params: { ...drone, pitch }, ...(first ? { gate: 1 } : {}) });
    probes.push({ t: at(bar) + 0.15, dur: BAR_S - 0.3, hz: pitch });
  }
  events.push({ t: at(bellowBar) - 0.05, gate: 0 }, { t: at(bellowBar), call: "bellow" });
  events.push({ t: at(32) - 0.05, gate: 0 }, { t: at(32), call: "growl" });
  events.sort((a, b) => a.t - b.t);
  return { kind: "creature", id: "gator", creature: "alligator", events, probes };
}

/** The elephant's trumpet locks to its trunk's resonances, none of them in F minor: it answers
 *  the scat with its own call, twice. */
function elephant(): CreaturePart {
  const events: CreatureEvent[] = [
    { t: at(17), call: "trumpet" },
    { t: at(32, 1), call: "trumpet" },
  ];
  return { kind: "creature", id: "elephant", creature: "elephant", events, probes: [] };
}

/** A staccato line on a creature's pitch: notes as `[beat, note, beats]` in `bar`. */
function line(
  bar: number,
  notes: readonly (readonly [beat: number, note: string, beats: number])[],
  pitchKey: string,
): { events: CreatureEvent[]; probes: CreaturePart["probes"][number][] } {
  const events: CreatureEvent[] = [];
  const probes: CreaturePart["probes"][number][] = [];
  for (const [beat, note, beats] of notes) {
    const t = at(bar, beat);
    const dur = beats * BEAT_S * 0.75;
    events.push({ t: t - 0.02, params: { [pitchKey]: hz(note) } }, { t, gate: 1 });
    events.push({ t: t + dur, gate: 0 });
    probes.push({ t, dur, hz: hz(note) });
  }
  return { events, probes };
}

/** The seal answers the lead's second line two octaves up, zaps the fills and falls through the break. */
function seal(): CreaturePart {
  const echo = line(
    19,
    [
      [0, "G5", 0.5],
      [0.5, "Bb5", 0.25],
      [0.75, "G5", 0.25],
      [1, "Bb5", 0.5],
      [1.5, "C6", 0.25],
      [1.75, "Bb5", 0.25],
      [2, "G5", 0.5],
      [2.5, "Eb5", 1.2],
    ],
    "pitch",
  );
  const events: CreatureEvent[] = [
    ...FILL_BARS.slice(0, 2).map((bar) => ({ t: at(bar, 3.5), call: "zap" })),
    { t: at(19) - 0.1, gate: 0, params: { pulse: 0.35, pulseRate: 22, rough: 0.05 } },
    ...echo.events,
    { t: at(22), call: "trill" },
  ];
  events.sort((a, b) => a.t - b.t);
  return { kind: "creature", id: "seal", creature: "seal", events, probes: echo.probes };
}

/** The songbird answers the lead's third line three octaves up, then doubles the phone an octave
 *  above it through the last hook. */
function bird(): CreaturePart {
  const answerLine = line(
    21,
    [
      [0, "C7", 0.25],
      [0.25, "Bb6", 0.25],
      [0.5, "Ab6", 0.25],
      [0.75, "F6", 0.25],
      [1, "Ab6", 0.5],
      [1.5, "F6", 0.5],
      [2.5, "Ab6", 0.25],
      [2.75, "Ab6", 0.25],
      [3, "F6", 0.5],
      [3.5, "C6", 0.45],
    ],
    "pitch",
  );
  const events: CreatureEvent[] = [
    { t: 0, gate: 0, params: { voices: 0, drive: 0.3 } },
    ...answerLine.events,
  ];
  const probes = [...answerLine.probes];
  for (const note of riffPlays().filter((n) => n.t >= at(24))) {
    const pitch = note.hz * 2;
    const dur = (note.off - note.t) * 0.8;
    events.push({ t: note.t - 0.015, params: { pitch } }, { t: note.t, gate: 1 });
    events.push({ t: note.t + dur, gate: 0 });
    probes.push({ t: note.t, dur, hz: pitch });
  }
  return { kind: "creature", id: "bird", creature: "songbird", events, probes };
}

// ---------------------------------------------------------------- the phone

/** The bars the phone's tone starts a pass at: it rests through the trade. */
export const RIFF_PASSES = [0, 4, 8, 12, 24, 28];

export interface RiffPlay {
  /** When the note starts and stops sounding. */
  readonly t: number;
  readonly off: number;
  readonly hz: number;
  readonly note: RiffNote;
  /** Its place in the tone, 0-35. */
  readonly index: number;
}

/** Every note the phone plays, in order. */
export function riffPlays(): RiffPlay[] {
  return RIFF_PASSES.flatMap((bar) =>
    RIFF_NOTES.map((note, index) => ({
      t: at(bar) + note.startMs / 1000,
      off: at(bar) + note.offMs / 1000,
      hz: note.hz,
      note,
      index,
    })),
  );
}

// ---------------------------------------------------------------- the band

export const PARTS: readonly Part[] = [
  LEAD,
  choir(0),
  choir(1),
  choir(2),
  drums(),
  hats(),
  bass(),
  gator(),
  elephant(),
  seal(),
  bird(),
];

/** What tools/chimera-band renders: every part but the phone's, which the phone plays itself. */
export const PLAN = { duration: DURATION_S, parts: PARTS };

/** Where each stem sits in the mix: gain over its peak-normalised stem, pan -1 (left) to 1. */
export const MIX: Readonly<Record<string, { readonly gain: number; readonly pan: number }>> = {
  lead: { gain: 1, pan: 0 },
  choir1: { gain: 0.2, pan: -0.55 },
  choir2: { gain: 0.22, pan: 0.55 },
  choir3: { gain: 0.18, pan: 0 },
  drums: { gain: 0.9, pan: 0 },
  hats: { gain: 0.32, pan: 0.3 },
  bass: { gain: 0.7, pan: -0.1 },
  gator: { gain: 0.3, pan: 0.05 },
  elephant: { gain: 0.4, pan: -0.4 },
  seal: { gain: 0.3, pan: 0.45 },
  bird: { gain: 0.14, pan: -0.3 },
};

/** The phone's buzzer in the same mix. */
export const PHONE_MIX = { gain: 0.09, pan: 0.2 };

/** A stretch of the song with only some of the band, for the write-up's players. */
export interface Solo {
  /** Part ids; `phone` is the buzzer. */
  readonly parts: readonly string[];
  /** Bars it runs from and to. */
  readonly from: number;
  readonly to: number;
}

export const SOLOS: Readonly<Record<string, Solo>> = {
  phone: { parts: ["phone"], from: 0, to: 4 },
  lead: { parts: ["lead"], from: 7, to: 12 },
  choir: { parts: ["choir1", "choir2", "choir3"], from: 4, to: 12 },
  drums: { parts: ["drums", "hats"], from: 4, to: 8 },
  bass: { parts: ["bass"], from: 4, to: 8 },
  gator: { parts: ["gator"], from: 20, to: 24 },
  elephant: { parts: ["elephant"], from: 17, to: 18 },
  seal: { parts: ["seal"], from: 19, to: 24 },
  bird: { parts: ["bird"], from: 24, to: 28 },
  trade: {
    parts: ["lead", "drums", "hats", "bass", "gator", "elephant", "seal", "bird"],
    from: 16,
    to: 24,
  },
};
