// Measures the budgets of plan 34 D11 on the built module, in Node, as a host pays them (through
// `wasmGame` and `localGame`): compiling the module, a session's start (`update(0)`: the engine's
// initialisation) and a tic with its frame.
//
//   mise exec -- vp run @heywood.dev/nokia-doom#measure
import { readFileSync } from "node:fs";
import { DOOM_PACKAGE_URL } from "../src/index.ts";
import { loadSdk } from "./sdk.ts";
import { DEFAULT_START, parseKeys } from "./session.ts";

const LOADS = 9;
const STARTS = 20;
const PLAY_MS = 60_000;
/** Walking, turning and firing for the whole minute, so most tics draw a new view. */
const KEYS = Array.from({ length: PLAY_MS / 2000 }, (_, i) => {
  const at = i * 2000;
  return `${at + 100}:2+ ${at + 900}:5 ${at + 1000}:2- ${at + 1100}:${i % 2 ? 4 : 6}+ ${at + 1900}:${i % 2 ? 4 : 6}-`;
}).join(" ");

function summary(samples: number[]): string {
  const sorted = [...samples].sort((a, b) => a - b);
  const at = (share: number): string =>
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!.toFixed(2);
  return `median ${at(0.5)} ms, 99th percentile ${at(0.99)} ms, max ${sorted.at(-1)!.toFixed(2)} ms (${sorted.length} samples)`;
}

const sdk = await loadSdk();
const fonts = { game: sdk.GAME_DIGITS };

/** How long `work` takes: the first run, then the median of `runs` in all. */
function timed<T>(runs: number, work: () => T): { result: T; text: string } {
  const samples: number[] = [];
  let result!: T;
  for (let i = 0; i < runs; i++) {
    const started = performance.now();
    result = work();
    samples.push(performance.now() - started);
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)]!;
  return {
    result,
    text: `first ${samples[0]!.toFixed(1)} ms, median ${median.toFixed(1)} ms, max ${sorted.at(-1)!.toFixed(1)} ms (${runs} runs)`,
  };
}

// What a load is in the sandbox worker, inside the 5000 ms load watchdog: the package's text to
// a checked package (JSON and base64), then the module compiled.
const packageText = readFileSync(DOOM_PACKAGE_URL, "utf8");
const parsed = timed(LOADS, () => sdk.parseGamePackage(packageText));
console.log(`package: ${Buffer.byteLength(packageText)} bytes; parseGamePackage: ${parsed.text}`);
const wasm = parsed.result.wasm!;
const compiled = timed(LOADS, () => sdk.wasmGame(parsed.result.manifest, wasm));
console.log(`module: ${wasm.length} bytes; wasmGame: ${compiled.text}`);
// V8 compiles a function when it first runs, so the first start below pays for most of it.
const game = sdk.localGame(compiled.result);

const starts: number[] = [];
for (let i = 0; i < STARTS; i++) {
  const started = performance.now();
  const session = game.start(DEFAULT_START, fonts);
  starts.push(performance.now() - started);
  if (session.failure !== undefined) throw new Error(session.failure);
  session.dispose();
}
console.log(`update(0), the engine's initialisation: ${summary(starts)}`);

const session = game.start(DEFAULT_START, fonts);
const keys = parseKeys(KEYS);
const tics: number[] = [];
let next = 0;
for (let wake = session.wake(); wake !== null && wake <= PLAY_MS; wake = session.wake()) {
  for (; keys[next] !== undefined && keys[next]!.at < wake; next++) {
    const key = keys[next]!;
    if (key.down) session.keyDown(key.key, key.at);
    else session.keyUp(key.key, key.at);
  }
  const started = performance.now();
  session.advance(wake);
  tics.push(performance.now() - started);
  if (session.failure !== undefined) throw new Error(`at ${wake} ms: ${session.failure}`);
}
console.log(`a tic with its frame, over ${PLAY_MS / 1000} s of play: ${summary(tics)}`);
