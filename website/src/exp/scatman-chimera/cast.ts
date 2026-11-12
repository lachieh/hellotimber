// The band: eight simulated voices, who each one is, what it is singing at a time, when it may
// bop, and which of them the panes show. Pure.
import type { BeatboxPart, VoicePart } from "./plan";
import { BAR_S, LEAD_IN_S, PARTS, SECTIONS } from "./score";

export interface Performer {
  /** The part it sings (score.ts). */
  readonly id: string;
  readonly name: string;
  readonly plays: string;
  /** The body CHIMERA gives it, which sets its head's size and its voice. */
  readonly body: "male" | "female" | "child";
}

export const CAST: readonly Performer[] = [
  { id: "riff", name: "Riff", plays: "the arpeggio", body: "child" },
  { id: "lead", name: "Lead", plays: "scat", body: "male" },
  { id: "drums", name: "Beatboxer", plays: "kick, snare", body: "male" },
  { id: "hats", name: "Beatboxer", plays: "hats, clicks, pops", body: "female" },
  { id: "choir1", name: "Choir", plays: "top", body: "female" },
  { id: "choir2", name: "Choir", plays: "middle", body: "child" },
  { id: "choir3", name: "Choir", plays: "bottom", body: "female" },
  { id: "bass", name: "Hummer", plays: "bass", body: "male" },
];

const ALL = CAST.map((p) => p.id);
/** The band from its most prominent singer: who a layout with fewer seats than singers shows. */
export const BILLING: readonly string[] = [
  "lead",
  "riff",
  "drums",
  "hats",
  "bass",
  "choir1",
  "choir2",
  "choir3",
];
const CHOIR = ["choir1", "choir2", "choir3"];
const RHYTHM = ["drums", "hats", "bass"];

// ---------------------------------------------------------------- cues

/** Something a performer sings or strikes at a time. */
export interface Cue {
  readonly t: number;
  readonly dur: number;
  /** What is written at its mouth while it lasts: the syllable, or the beatbox symbol. */
  readonly text: string;
}

function cuesOf(id: string): Cue[] {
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
      dur: Math.max(0.1, h.len ?? 0),
      text: h.sound === "m" ? "mm" : h.sound,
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

// ---------------------------------------------------------------- manners

/** The sections the whole band keeps a beat through. */
const GROOVES: ReadonlySet<string> = new Set(["riff", "hook1", "trade", "hook2"]);

/**
 * Whether a head may bop at `t`. Only while the band is keeping a beat for it: not through the
 * opening call (nobody is playing), not through the roll call (the lead is speaking), not in the
 * break that ends the trade (everyone has stopped), and not once the last chord has landed.
 */
export function bopping(t: number): boolean {
  const bar = (t - LEAD_IN_S) / BAR_S;
  const section = SECTIONS.find((s) => bar >= s.bar && bar < s.bar + s.bars);
  if (section === undefined || !GROOVES.has(section.id)) return false;
  // The trade's last bar is the break: the band stops on its first beat.
  return !(section.id === "trade" && bar >= section.bar + section.bars - 1);
}

// ---------------------------------------------------------------- shots

/** The bar the title is first sung in: the opening scat comes before it. */
const CALL_BAR = SECTIONS.find((section) => section.id === "call")!.bar;

/** The shots from the title on, in bars counted from the bar it is first sung in. */
const FROM_THE_CALL: readonly (readonly [bar: number, ids: readonly string[]])[] = [
  [1, ALL],
  [3, ["riff"]],
  [4.6, ["lead"]],
  [6, RHYTHM],
  [8.6, ["lead"]],
  [11, CHOIR],
  [13, ALL],
  [15, ["riff", "lead"]],
  // The roll call: the lead, and whoever answers for the part it names.
  [17, ["lead", "hats"]],
  [18, ["lead", ...CHOIR]],
  [19, ["lead", "hats"]],
  [21, ["lead", "bass"]],
  [22, ["lead", "hats"]],
  [24, ALL],
  // The trade: the lead, then its answer.
  [25, ["lead"]],
  [26, ["riff"]],
  [27, ["lead"]],
  [28, CHOIR],
  [29, ["lead"]],
  [30, ["drums", "hats"]],
  [31, ["lead", ...CHOIR]],
  [32, ["lead"]],
  [33, ALL],
  [35, ["lead", "riff"]],
  [37, RHYTHM],
  [39, ALL],
  [40.6, ["lead", ...CHOIR]],
  [42, ALL],
];

/** The shot list: from its bar on, the display shows these performers. The opening scat and the
 *  title after it are the lead's alone. */
export const SHOTS: readonly (readonly [bar: number, ids: readonly string[]])[] = [
  [0, ["lead"]],
  ...FROM_THE_CALL.map(([bar, ids]) => [CALL_BAR + bar, ids] as const),
];

/** The performers on the display at `t`: everyone before the song starts. */
export function shownAt(t: number): readonly string[] {
  if (t <= 0) return ALL;
  const bar = (t - LEAD_IN_S) / BAR_S;
  let shot = SHOTS[0]!;
  for (const next of SHOTS) if (bar >= next[0]) shot = next;
  return shot[1];
}

/** How many heads the shot list ever shows at once, by name: what a listener may hold the
 *  display on. */
export const GROUPS: readonly {
  readonly id: string;
  readonly name: string;
  readonly count: number;
}[] = [
  { id: "1", name: "Solo", count: 1 },
  { id: "2", name: "2 up", count: 2 },
  { id: "3", name: "3 up", count: 3 },
  { id: "4", name: "4 up", count: 4 },
  { id: "everyone", name: "Everyone", count: CAST.length },
];

/** The performers on the display at `t` of those `on` (the most prominent first): whoever the
 *  shot list shows, or as many as `layout` (a group's id) holds it on. */
export function headsAt(t: number, layout: string, on: readonly string[]): readonly string[] {
  const group = GROUPS.find((other) => other.id === layout);
  if (group === undefined) return shownAt(t).filter((id) => on.includes(id));
  // On the display they stand in the band's own order.
  const held = on.slice(0, group.count);
  return ALL.filter((id) => held.includes(id));
}

export interface Cell {
  readonly id: string;
  /** Its box on the display, as fractions of the display's width and height. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A head needs a box at least this wide for its height, or it is drawn smaller to fit across. */
const HEAD_ASPECT = 0.72;

/** How many heads across a tall display shows `count` at their largest, preferring fewer across
 *  unless more makes them a tenth bigger. */
function acrossTall(count: number, aspect: number): number {
  const size = (across: number) =>
    Math.min(1 / Math.ceil(count / across), aspect / across / HEAD_ASPECT);
  const choices = [1, 2, 3].filter((across) => across <= count);
  const best = Math.max(...choices.map(size));
  return choices.find((across) => size(across) >= 0.9 * best)!;
}

/**
 * Boxes for `ids` on a display `aspect` wide per high. A wide display: one row for up to four,
 * two rows beyond. A tall one (a phone held upright, a reel): the heads stack, as many across
 * (three at most) as shows them largest. Each box is no wider than a head needs, so a lone
 * singer is not lost in a wide screen.
 */
export function layout(ids: readonly string[], aspect: number): Cell[] {
  const across =
    aspect < 1 ? acrossTall(ids.length, aspect) : ids.length > 4 ? Math.ceil(ids.length / 2) : 4;
  const rows = Math.max(1, Math.ceil(ids.length / across));
  const perRow = Math.ceil(ids.length / rows);
  const height = 1 / rows;
  // A head and the words in front of its mouth sit well in a box about as wide as it is tall.
  const width = Math.min(1 / perRow, (height * 1.15) / aspect);
  return ids.map((id, i) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, ids.length - row * perRow);
    const left = (1 - width * inRow) / 2;
    return { id, x: left + (i - row * perRow) * width, y: row * height, width, height };
  });
}
