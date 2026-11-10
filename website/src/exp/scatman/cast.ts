// The band: twelve 3310s, who each one is, where it stands, and what the camera does. Pure.
import type { Creature } from "./lcd";
import { at, BAR_S, LEAD_IN_S, PARTS, riffPlays } from "./score/score";
import type { BeatboxPart, VoicePart } from "./score/score";

export type Look =
  | { readonly kind: "composer" }
  | { readonly kind: "face"; readonly captions: boolean }
  | { readonly kind: "creature"; readonly creature: Creature };

export interface Performer {
  /** The part it plays (score.ts), or `phone` for the riff. */
  readonly id: string;
  readonly name: string;
  readonly plays: string;
  readonly look: Look;
  /** Where it stands, in world units: a phone is 10 tall. */
  readonly position: readonly [x: number, y: number, z: number];
}

const FACE = { kind: "face", captions: false } as const;
const SINGS = { kind: "face", captions: true } as const;

/** Columns and rows of the riser, in world units: each row stands most of a phone above the one
 *  in front, so every screen shows over the heads before it. */
const COLUMNS = [-10.5, -3.5, 3.5, 10.5] as const;
const ROW_RISE = 8;
const ROW_DEPTH = 8;

function spot(row: number, column: number): Performer["position"] {
  return [COLUMNS[column]!, row * ROW_RISE, (1 - row) * ROW_DEPTH];
}

const creature = (name: Creature): Look => ({ kind: "creature", creature: name });

/** Front to back: the soloists between the beatboxers, the choir and the bass, the bestiary. */
export const CAST: readonly Performer[] = [
  { id: "drums", name: "Beatboxer", plays: "kick, snare", look: SINGS, position: spot(0, 0) },
  { id: "lead", name: "Lead", plays: "scat", look: SINGS, position: spot(0, 1) },
  { id: "phone", name: "3310", plays: "riff", look: { kind: "composer" }, position: spot(0, 2) },
  { id: "hats", name: "Beatboxer", plays: "hi-hats", look: SINGS, position: spot(0, 3) },
  { id: "choir1", name: "Choir", plays: "top", look: FACE, position: spot(1, 0) },
  { id: "choir2", name: "Choir", plays: "middle", look: FACE, position: spot(1, 1) },
  { id: "choir3", name: "Choir", plays: "bottom", look: FACE, position: spot(1, 2) },
  { id: "bass", name: "Hummer", plays: "bass", look: SINGS, position: spot(1, 3) },
  {
    id: "gator",
    name: "Alligator",
    plays: "sub bass",
    look: creature("alligator"),
    position: spot(2, 0),
  },
  {
    id: "elephant",
    name: "Elephant",
    plays: "brass",
    look: creature("elephant"),
    position: spot(2, 1),
  },
  { id: "seal", name: "Seal", plays: "echo, falls", look: creature("seal"), position: spot(2, 2) },
  {
    id: "bird",
    name: "Songbird",
    plays: "riff, an octave up",
    look: creature("songbird"),
    position: spot(2, 3),
  },
];

// ---------------------------------------------------------------- cues

/** Something a performer does at a time: a syllable, a drum, a note. */
export interface Cue {
  readonly t: number;
  readonly dur: number;
  /** What its LCD says while it lasts. */
  readonly text: string;
  /** The riff note's place in the tone, for the phone. */
  readonly index?: number;
}

/** How a beatbox sound is spelt on the LCD. */
const SOUND_TEXT: Readonly<Record<string, string>> = {
  B: "B",
  Pf: "Pf",
  t: "t",
  tss: "tss",
  kch: "kch",
  m: "mmm",
};

function cuesOf(id: string): Cue[] {
  if (id === "phone") {
    return riffPlays().map((n) => ({
      t: n.t,
      dur: n.off - n.t,
      text: n.note.token,
      index: n.index,
    }));
  }
  const part = PARTS.find((p) => p.id === id);
  if (part?.kind === "voice") {
    return (part as VoicePart).phrases
      .flat()
      .map((n) => ({ t: n.t, dur: n.dur, text: n.text }))
      .sort((a, b) => a.t - b.t);
  }
  if (part?.kind === "beatbox") {
    return (part as BeatboxPart).hits.map((h) => ({
      t: h.t,
      dur: Math.max(0.09, h.len ?? 0),
      text: SOUND_TEXT[h.sound] ?? h.sound,
    }));
  }
  return [];
}

/** Every performer's cues, in time order. */
export const CUES: ReadonlyMap<string, readonly Cue[]> = new Map(
  CAST.map((performer) => [performer.id, cuesOf(performer.id)]),
);

/** The cue of `id` sounding at `t`, if any. */
export function cueAt(id: string, t: number): Cue | undefined {
  const cues = CUES.get(id);
  if (cues === undefined) return undefined;
  let low = 0;
  let high = cues.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (cues[mid]!.t <= t) low = mid + 1;
    else high = mid - 1;
  }
  const cue = cues[high];
  return cue !== undefined && t < cue.t + cue.dur ? cue : undefined;
}

// ---------------------------------------------------------------- camera

/** What a shot frames: one performer, a row, or the whole band. */
export type Focus = "band" | "rhythm" | "choir" | "bestiary" | (string & {});

const ROWS: Readonly<Record<string, readonly string[]>> = {
  rhythm: ["drums", "lead", "phone", "hats"],
  choir: ["choir1", "choir2", "choir3", "bass"],
  bestiary: ["gator", "elephant", "seal", "bird"],
};

/** The shot list: from its bar on, the camera holds `focus`. */
export const SHOTS: readonly (readonly [bar: number, focus: Focus])[] = [
  [0, "phone"],
  [2.75, "lead"],
  [4.5, "band"],
  [7.5, "lead"],
  [10, "band"],
  [12, "choir"],
  [14, "rhythm"],
  [15.5, "lead"],
  [17, "elephant"],
  [18, "lead"],
  [19, "seal"],
  [20, "lead"],
  [21, "bird"],
  [22, "gator"],
  [23.5, "lead"],
  [24.5, "band"],
  [26, "bestiary"],
  [28, "phone"],
  [29, "rhythm"],
  [30, "band"],
  [31.75, "lead"],
  [33, "band"],
];

export function focusAt(t: number): Focus {
  const bar = (t - LEAD_IN_S) / BAR_S;
  let focus: Focus = SHOTS[0]![1];
  for (const [from, shot] of SHOTS) if (bar >= from) focus = shot;
  return focus;
}

/** The vertical field of view the stage is shot at, degrees. */
export const FOV = 32;

export interface Framing {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

/** Where the camera stands for `focus` in a view `aspect` wide per high. */
export function framing(focus: Focus, aspect: number): Framing {
  const ids = ROWS[focus] ?? (focus === "band" ? CAST.map((p) => p.id) : [focus]);
  const spots = CAST.filter((p) => ids.includes(p.id)).map((p) => p.position);
  const xs = spots.map((p) => p[0]);
  const ys = spots.map((p) => p[1]);
  const zs = spots.map((p) => p[2]);
  const centre = [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
    (Math.min(...zs) + Math.max(...zs)) / 2,
  ] as const;
  // Fit the phones (10 tall, 5 wide) with a margin, by height and by width; one phone alone gets
  // room for its neighbours' shoulders.
  const halfHeight = (Math.max(...ys) - Math.min(...ys)) / 2 + (spots.length === 1 ? 8 : 6.5);
  const halfWidth = (Math.max(...xs) - Math.min(...xs)) / 2 + 4.5;
  const tan = Math.tan((FOV / 2) * (Math.PI / 180));
  const distance = Math.max(halfHeight / tan, halfWidth / (tan * aspect));
  // The nearest phone is in front of the centre the distance is measured from.
  const near = Math.max(...zs) - centre[2];
  return {
    position: [centre[0] * 0.85, centre[1] + distance * 0.1, centre[2] + near + distance],
    target: centre,
  };
}

/** Bars the whole band grooves through: everyone moves on the beat. */
export function grooving(t: number): boolean {
  return t >= at(4) && t < at(33);
}
