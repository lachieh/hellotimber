import { describe, expect, it } from "vite-plus/test";
import { BUILT, doomWasm, startDoom, suiteName, ticMs } from "./support/doom.ts";

// Tone indices whose pitch is known without the table: the PC timer's 1 193 181 Hz over the
// divisors 6818, 3418 and 1709 (tones 1, 25 and 49, an octave apart).
const LOW = 1;
const MID = 25;
const HIGH = 49;
const HZ = { [LOW]: 175, [MID]: 349, [HIGH]: 698 } as const;
/** When sample `n` of an effect starts, in ms from its start: 140 samples a second. */
const sampleMs = (n: number): number => Math.round((n * 1000) / 140);

interface Note {
  readonly hz: number;
  readonly ms: number;
}
interface Cue {
  /** The session ms of the `update` that sent it. */
  readonly at: number;
  readonly notes: readonly Note[];
}

/**
 * The module alone, on E1M1 where nothing makes a sound by itself: `play` starts an effect of
 * `samples` in the tic at hand, and `run` plays tics, collecting the `nokia.notes` cues.
 */
function sounder(wasm: Uint8Array) {
  const cues: Cue[] = [];
  let now = 0;
  let tic = 0;
  const instance = new WebAssembly.Instance(
    new WebAssembly.Module(wasm as Uint8Array<ArrayBuffer>),
    {
      nokia: {
        level: () => 3,
        choice: () => 0,
        over() {},
        notes(pointer: number, count: number) {
          const view = new DataView(exports.memory.buffer, pointer, count * 8);
          const notes = Array.from({ length: count }, (_, i) => ({
            hz: view.getUint32(i * 8, true),
            ms: view.getUint32(i * 8 + 4, true),
          }));
          cues.push({ at: now, notes });
        },
      },
    },
  );
  const exports = instance.exports as unknown as {
    memory: WebAssembly.Memory;
    update(now: number): number;
    debug_scratch(): number;
    debug_sound(count: number): void;
  };
  exports.update(0);
  return {
    cues,
    /** The session ms of the tic at hand. */
    get now() {
      return now;
    },
    /** Starts an effect now; it is sent with the next tic. */
    play(samples: readonly number[]) {
      new Uint8Array(exports.memory.buffer, exports.debug_scratch(), samples.length).set(samples);
      exports.debug_sound(samples.length);
    },
    /** Plays `tics` tics. */
    run(tics: number) {
      for (let i = 0; i < tics; i++) {
        now = ticMs(++tic);
        exports.update(now);
      }
    },
  };
}

const total = (notes: readonly Note[]): number => notes.reduce((sum, note) => sum + note.ms, 0);
const rest = (samples: number): number[] => Array.from({ length: samples }, () => 0);
const tone = (index: number, samples: number): number[] =>
  Array.from({ length: samples }, () => index);

describe.skipIf(!BUILT)(suiteName("PC speaker effects as notes"), () => {
  const wasm = doomWasm();
  /** An effect of `samples` started at tic 10 and played for a second: its cues. */
  function cuesOf(samples: readonly number[]): { started: number; cues: Cue[] } {
    const sound = sounder(wasm);
    sound.run(10);
    const started = sound.now;
    sound.play(samples);
    sound.run(35);
    return { started, cues: sound.cues };
  }

  it("is silent until an effect starts", () => {
    const sound = sounder(wasm);
    sound.run(70);
    expect(sound.cues).toEqual([]);
  });

  it("sends an effect in the tic after it started, as (hz, ms) notes", () => {
    const { started, cues } = cuesOf([LOW, MID, HIGH]);
    expect(cues).toEqual([
      {
        at: started + 29,
        notes: [
          { hz: HZ[LOW], ms: 7 },
          { hz: HZ[MID], ms: 7 },
          { hz: HZ[HIGH], ms: 7 },
        ],
      },
    ]);
  });

  it("merges equal consecutive tones into one note", () => {
    const { cues } = cuesOf([...tone(LOW, 3), ...tone(MID, 2), LOW, ...tone(HIGH, 14)]);
    expect(cues).toHaveLength(1);
    expect(cues[0]!.notes).toEqual([
      { hz: HZ[LOW], ms: 21 },
      { hz: HZ[MID], ms: 15 },
      { hz: HZ[LOW], ms: 7 },
      { hz: HZ[HIGH], ms: 100 },
    ]);
  });

  it("keeps an effect's length to the ms, whatever its notes round to", () => {
    // 140 samples of two tones in turn: a second of notes of 7 and 8 ms.
    const samples = Array.from({ length: 140 }, (_, i) => (i % 2 ? MID : LOW));
    const { cues } = cuesOf(samples);
    expect(cues).toHaveLength(1);
    expect(cues[0]!.notes).toHaveLength(140);
    expect(total(cues[0]!.notes)).toBe(1000);
    expect(new Set(cues[0]!.notes.map((note) => note.ms))).toEqual(new Set([7, 8]));
  });

  it("holds the tone through a rest shorter than a tic, so the effect is not shortened", () => {
    const { cues } = cuesOf([LOW, 0, MID, MID, ...rest(3), HIGH]);
    expect(cues).toHaveLength(1);
    expect(cues[0]!.notes).toEqual([
      { hz: HZ[LOW], ms: 14 },
      { hz: HZ[MID], ms: 36 },
      { hz: HZ[HIGH], ms: 7 },
    ]);
    expect(total(cues[0]!.notes)).toBe(sampleMs(8));
  });

  it("keeps a rest of a tic or more: what follows is a cue of its own, on time", () => {
    const { started, cues } = cuesOf([...tone(LOW, 4), ...rest(8), ...tone(MID, 4)]);
    expect(cues).toHaveLength(2);
    expect(cues[0]).toEqual({ at: started + 29, notes: [{ hz: HZ[LOW], ms: 29 }] });
    // Samples 12 to 16: 86 to 114 ms after the start.
    expect(cues[1]!.notes).toEqual([{ hz: HZ[MID], ms: 28 }]);
    // Three tics on: 85 ms, the tic nearest to the sample.
    expect(cues[1]!.at - cues[0]!.at).toBe(ticMs(14) - ticMs(11));
  });

  it("sends a part that is due between two tics with the next one, and still ends it on time", () => {
    // The second part is due at sample 9, a sample after a tic: the next tic (sample 12) sends
    // it three samples late, without those samples.
    const { cues } = cuesOf([...tone(LOW, 4), ...rest(5), ...tone(MID, 5), ...tone(HIGH, 4)]);
    expect(cues).toHaveLength(2);
    expect(cues[1]!.at - cues[0]!.at).toBe(ticMs(14) - ticMs(11));
    expect(cues[1]!.notes).toEqual([
      { hz: HZ[MID], ms: sampleMs(14) - sampleMs(12) },
      { hz: HZ[HIGH], ms: sampleMs(18) - sampleMs(14) },
    ]);
  });

  it("waits out a rest at the start and drops one at the end", () => {
    const { cues } = cuesOf([...rest(8), ...tone(LOW, 4), ...rest(40)]);
    expect(cues).toHaveLength(1);
    expect(cues[0]!.notes).toEqual([{ hz: HZ[LOW], ms: 29 }]);
    // Two tics after the tic it started in.
    expect(cues[0]!.at).toBe(ticMs(13));
  });

  it("takes a tone the PC speaker has no pitch for as silence", () => {
    const { cues } = cuesOf([...tone(LOW, 4), ...tone(200, 8), ...tone(MID, 4)]);
    expect(cues.map((cue) => cue.notes)).toEqual([
      [{ hz: HZ[LOW], ms: 29 }],
      [{ hz: HZ[MID], ms: 28 }],
    ]);
  });

  it("gives every note a whole, positive hz and ms", () => {
    const samples = Array.from({ length: 300 }, (_, i) => (i * 37) % 128);
    const { cues } = cuesOf(samples);
    const notes = cues.flatMap((cue) => cue.notes);
    expect(notes.length).toBeGreaterThan(250);
    for (const note of notes) {
      expect(Number.isInteger(note.hz) && note.hz > 0).toBe(true);
      expect(Number.isInteger(note.ms) && note.ms > 0).toBe(true);
    }
  });
});

describe.skipIf(!BUILT)(suiteName("one voice"), () => {
  const wasm = doomWasm();

  it("a new effect replaces the one playing: its later parts are never sent", () => {
    const sound = sounder(wasm);
    sound.run(10);
    sound.play([...tone(LOW, 4), ...rest(40), ...tone(MID, 4)]);
    sound.run(3);
    sound.play(tone(HIGH, 20));
    sound.run(35);
    expect(sound.cues.map((cue) => cue.notes)).toEqual([
      [{ hz: HZ[LOW], ms: 29 }],
      [{ hz: HZ[HIGH], ms: 143 }],
    ]);
  });

  it("of two effects started in one tic, the later is the one sent", () => {
    const sound = sounder(wasm);
    sound.run(10);
    sound.play(tone(LOW, 20));
    sound.play(tone(MID, 20));
    sound.run(35);
    expect(sound.cues.map((cue) => cue.notes)).toEqual([[{ hz: HZ[MID], ms: 143 }]]);
  });

  it("sends at most one cue in a call, so a host can count on it", () => {
    const doom = startDoom();
    doom.down("5", 1000);
    doom.run(6000);
    const sounds = doom.effects.filter((effect) => effect.kind === "sound");
    expect(sounds.length).toBeGreaterThan(5);
    expect(new Set(sounds.map((effect) => effect.at)).size).toBe(sounds.length);
  });
});

describe.skipIf(!BUILT)(suiteName("the WAD's effects"), () => {
  it("the pistol's shot is its PC speaker lump: 27 samples, 193 ms", () => {
    const doom = startDoom();
    doom.tap("5", 1000);
    doom.run(1500);
    const sounds = doom.effects.flatMap((effect) => (effect.kind === "sound" ? [effect] : []));
    expect(sounds).toHaveLength(1);
    const sound = sounds[0]!.sound;
    if (typeof sound === "string") throw new Error("the shot is a stock sound");
    expect(total(sound.notes)).toBe(sampleMs(27));
    expect(sound.notes.length).toBeGreaterThan(20);
    expect(sound.notes.length).toBeLessThanOrEqual(27);
  });

  it("a shot replaces the shot before it: each is a whole cue", () => {
    const doom = startDoom();
    doom.down("5", 1000);
    doom.run(4000);
    const sounds = doom.effects.flatMap((effect) => (effect.kind === "sound" ? [effect] : []));
    expect(sounds.length).toBeGreaterThan(3);
    for (const { sound } of sounds) expect(sound).toEqual(sounds[0]!.sound);
  });

  it("there is no music: an idle minute is silent", () => {
    const doom = startDoom();
    doom.run(60_000);
    expect(doom.effects).toEqual([]);
  });
});
