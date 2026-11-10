// The band: eight simulated voices, who each one is, what it is singing at a time, and when it
// may bop. Pure.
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
