// Render the all-CHIMERA Scatman's audio from its score:
//
//   mise exec -- vp run website#scatman-chimera-render
//
// 1. writes the score's plan and runs tools/chimera-band on it (needs `cargo`): one WAV stem per
//    performer, their tracks, their telemetry and a report of what was sung;
// 2. mixes the stems (score.ts `MIX`) and encodes them (needs `ffmpeg`);
// 3. writes website/public/exp/scatman-chimera/: `mix.mp3`, `stems/<part>.mp3`,
//    `solo/<name>.mp3`, `tracks.json`,
//    `tele.json` and `render.json`.
//
// Runs under Node's type stripping: imports only node:* and the score, with `.ts` extensions.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { planHash, TRACK_CHANNELS } from "../../src/features/experiments/scatman-chimera/plan.ts";
import {
  at,
  DURATION_S,
  MIX,
  PLAN,
  SOLOS,
} from "../../src/features/experiments/scatman-chimera/score.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const BAND = join(ROOT, "tools/chimera-band");
const WORK = join(BAND, "target/render-chimera");
const OUT = join(ROOT, "website/public/exp/scatman-chimera");
const FS = 48000;

mkdirSync(WORK, { recursive: true });
mkdirSync(join(OUT, "solo"), { recursive: true });
mkdirSync(join(OUT, "stems"), { recursive: true });

// ---------------------------------------------------------------- 1. stems

const plan = JSON.stringify(PLAN);
writeFileSync(join(WORK, "plan.json"), plan);
execFileSync(
  "cargo",
  [
    "run",
    "--release",
    "--quiet",
    "--manifest-path",
    join(BAND, "Cargo.toml"),
    "--",
    join(WORK, "plan.json"),
    WORK,
  ],
  { stdio: "inherit" },
);

/** A stem's samples (mono 32-bit float, as chimera-band writes them). */
function stem(id: string): Float32Array {
  const bytes = readFileSync(join(WORK, `${id}.wav`));
  return new Float32Array(bytes.buffer, bytes.byteOffset + 44, (bytes.length - 44) / 4);
}

const peak = (x: Float32Array) => x.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-9));

/** RMS over the stretches a stem sounds in (20 ms windows above -50 dB of its peak). */
function activeRms(x: Float32Array): number {
  const window = FS / 50;
  const floor = (peak(x) * 10 ** (-50 / 20)) ** 2;
  let sum = 0;
  let count = 0;
  for (let i = 0; i + window <= x.length; i += window) {
    let energy = 0;
    for (let j = i; j < i + window; j++) energy += x[j]! * x[j]!;
    if (energy / window > floor) {
      sum += energy;
      count += window;
    }
  }
  return count === 0 ? 0 : Math.sqrt(sum / count);
}

// ---------------------------------------------------------------- 2. mix

const samples = Math.round(DURATION_S * FS);

class Stereo {
  readonly left = new Float32Array(samples);
  readonly right = new Float32Array(samples);

  /** Add `x` at `gain`, panned with equal power (-1 left, 1 right), unity in the centre. */
  add(x: Float32Array, gain: number, pan: number): void {
    const angle = ((pan + 1) * Math.PI) / 4;
    const [l, r] = [gain * Math.cos(angle) * Math.SQRT2, gain * Math.sin(angle) * Math.SQRT2];
    const n = Math.min(samples, x.length);
    for (let i = 0; i < n; i++) {
      this.left[i]! += x[i]! * l;
      this.right[i]! += x[i]! * r;
    }
  }

  peak(): number {
    return Math.max(peak(this.left), peak(this.right));
  }
}

/** `ids` as they sit in the mix. */
function mixOf(ids: readonly string[]): Stereo {
  const mix = new Stereo();
  for (const id of ids) {
    const x = stems.get(id);
    const place = MIX[id];
    if (x === undefined || place === undefined) throw new Error(`No stem or mix for ${id}.`);
    mix.add(x, place.gain, place.pan);
  }
  return mix;
}

const stems = new Map(PLAN.parts.map((part) => [part.id, stem(part.id)]));
console.log("\nstem       peak → in the mix   active rms → in the mix");
for (const [id, x] of stems) {
  const gain = MIX[id]?.gain ?? 0;
  console.log(
    `${id.padEnd(9)} ${peak(x).toFixed(3)} → ${(peak(x) * gain).toFixed(2)}   ${db(activeRms(x)).toFixed(1)} dB → ${db(activeRms(x) * gain).toFixed(1)} dB`,
  );
}
const band = mixOf([...stems.keys()]);
/** The mix's peak at -1 dBFS. */
const master = 10 ** (-1 / 20) / band.peak();
console.log(
  `\nmix peak ${db(band.peak()).toFixed(1)} dB before the master gain of ${db(master).toFixed(1)} dB`,
);

// ---------------------------------------------------------------- 3. files

/** Encode channels as an MP3. */
function mp3(file: string, channels: Float32Array[], gain: number, kbps: number): void {
  const n = channels[0]!.length;
  const pcm = Buffer.alloc(n * channels.length * 2);
  for (let i = 0; i < n; i++) {
    for (const [c, x] of channels.entries()) {
      const v = Math.max(-1, Math.min(1, x[i]! * gain));
      pcm.writeInt16LE(Math.round(v * 32767), (i * channels.length + c) * 2);
    }
  }
  const format = ["-f", "s16le", "-ar", String(FS), "-ac", String(channels.length)];
  execFileSync(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-y",
      ...format,
      "-i",
      "pipe:0",
      "-codec:a",
      "libmp3lame",
      "-b:a",
      `${kbps}k`,
      file,
    ],
    { input: pcm, maxBuffer: 1 << 30 },
  );
}

mp3(join(OUT, "mix.mp3"), [band.left, band.right], master, 192);
// Each performer alone, at its level in the mix and not yet panned: the page plays these
// together, so a listener can turn a voice off.
for (const [id, x] of stems) {
  mp3(join(OUT, "stems", `${id}.mp3`), [x.slice(0, samples)], (MIX[id]?.gain ?? 0) * master, 96);
}

for (const [name, solo] of Object.entries(SOLOS)) {
  const mix = mixOf(solo.parts);
  const from = Math.max(0, Math.round((at(solo.from) - 0.3) * FS));
  const to = Math.min(samples, Math.round((at(solo.to) + 0.4) * FS));
  const sides = [mix.left.slice(from, to), mix.right.slice(from, to)];
  mp3(join(OUT, "solo", `${name}.mp3`), sides, 0.9 / Math.max(...sides.map(peak)), 128);
}

interface Tracks {
  readonly rate: number;
  readonly frames: number;
  readonly parts: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}
const tracks = JSON.parse(readFileSync(join(WORK, "tracks.json"), "utf8")) as Tracks;
const kept = Object.fromEntries(
  Object.entries(tracks.parts).map(([id, channels]) => [
    id,
    Object.fromEntries(Object.entries(channels).filter(([name]) => TRACK_CHANNELS.includes(name))),
  ]),
);
writeFileSync(
  join(OUT, "tracks.json"),
  JSON.stringify({ rate: tracks.rate, frames: tracks.frames, parts: kept }),
);
// The voices' telemetry goes as the renderer wrote it.
writeFileSync(join(OUT, "tele.json"), readFileSync(join(WORK, "tele.json")));

interface Report {
  readonly parts: readonly {
    readonly id: string;
    readonly notes: readonly { readonly hz: number | null; readonly cents: number | null }[];
    readonly hits: readonly { readonly sound: string; readonly lateMs: number }[];
  }[];
}
const report = JSON.parse(readFileSync(join(WORK, "report.json"), "utf8")) as Report;
const summary = report.parts.map((part) => {
  const read = part.notes.flatMap((note) => (note.cents === null ? [] : [note.cents]));
  const onsets: Record<string, [number, number]> = {};
  for (const hit of part.hits) {
    const [min, max] = onsets[hit.sound] ?? [Infinity, -Infinity];
    onsets[hit.sound] = [Math.min(min, hit.lateMs), Math.max(max, hit.lateMs)];
  }
  return {
    id: part.id,
    /** Notes with a pitch to measure, how many read as one, and how far off they were (cents). */
    notes: part.notes.length,
    read: read.length,
    meanCents: read.length === 0 ? null : Math.round(read.reduce((a, b) => a + b, 0) / read.length),
    worstCents: read.length === 0 ? null : Math.round(Math.max(...read.map(Math.abs))),
    /** Notes within half a semitone of the pitch asked for. */
    inTune: read.filter((cents) => Math.abs(cents) <= 50).length,
    /** Beatbox onsets against their hit times, earliest and latest per sound (ms). */
    onsets,
  };
});
writeFileSync(
  join(OUT, "render.json"),
  `${JSON.stringify({ plan: planHash(plan), seconds: DURATION_S, parts: summary }, null, 2)}\n`,
);

console.log("\npart      pitch (read/notes, in tune, mean, worst)   onsets");
for (const part of summary) {
  const pitch =
    part.notes === 0
      ? ""
      : `${part.read}/${part.notes}, ${part.inTune}, ${part.meanCents}c, ${part.worstCents}c`;
  const onsets = Object.entries(part.onsets)
    .map(([sound, [min, max]]) => `${sound} ${min.toFixed(0)}..${max.toFixed(0)} ms`)
    .join(", ");
  console.log(`${part.id.padEnd(9)} ${pitch.padEnd(40)} ${onsets}`);
}
console.log(`\nwrote ${OUT}`);
