// Writes the frames of one Doom session as PNGs, as a host would see them (through `wasmGame` and
// `localGame`). For looking at the LCD conversion and at what keys do.
//
//   mise exec -- vp run @hellotimber/nokia-doom#frames -- [options]
//
//   --until <ms>     how long to play (default 3000)
//   --keys <keys>    keys in the replay syntax: "400:6 2600:8+ 2750:8-" (default none)
//   --every <ms>     write the frame standing at each multiple of this (default 500);
//                    0 writes every frame that differs from the one before
//   --scale <n>      PNG pixels per LCD pixel (default 4)
//   --level <1-5>    the skill (default 3)
//   --out <dir>      where to write (default .cache/frames)
//
// Files are named `<ms, 6 digits>.png` after the session ms the frame was drawn at.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { DOOM_MANIFEST, DOOM_WASM_URL } from "../src/index.ts";
import { framePng } from "./png.ts";
import { loadSdk } from "./sdk.ts";
import { DEFAULT_START, parseKeys, playSession, type SessionFrame } from "./session.ts";

/** The frame standing at each multiple of `every` ms up to `until`, without repeats. */
export function sampled(
  frames: readonly SessionFrame[],
  every: number,
  until: number,
): SessionFrame[] {
  const picked: SessionFrame[] = [];
  let next = 0;
  for (let at = 0; at <= until; at += every) {
    while (next + 1 < frames.length && frames[next + 1]!.at <= at) next++;
    const frame = frames[next];
    if (frame !== undefined && frame.at <= at && picked.at(-1) !== frame) picked.push(frame);
  }
  return picked;
}

function whole(name: string, text: string, min: number): number {
  const value = Number(text);
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`--${name} ${text}: expected a whole number of at least ${min}`);
  }
  return value;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      until: { type: "string", default: "3000" },
      keys: { type: "string", default: "" },
      every: { type: "string", default: "500" },
      scale: { type: "string", default: "4" },
      level: { type: "string", default: "3" },
      out: { type: "string", default: fileURLToPath(new URL("../.cache/frames", import.meta.url)) },
    },
  });
  const until = whole("until", values.until, 0);
  const every = whole("every", values.every, 0);
  const scale = whole("scale", values.scale, 1);
  const level = whole("level", values.level, 1);

  let wasm: Uint8Array;
  try {
    wasm = new Uint8Array(readFileSync(DOOM_WASM_URL));
  } catch {
    throw new Error("dist/doom.wasm is absent: run `vp run @hellotimber/nokia-doom#build` first");
  }
  const sdk = await loadSdk();
  const module = sdk.localGame(sdk.wasmGame(DOOM_MANIFEST, wasm));
  const frames = playSession(module, { ...DEFAULT_START, level }, parseKeys(values.keys), until, {
    game: sdk.GAME_DIGITS,
  });
  const chosen = every === 0 ? frames : sampled(frames, every, until);

  const out = resolve(values.out);
  mkdirSync(out, { recursive: true });
  for (const { at, frame } of chosen) {
    writeFileSync(join(out, `${String(at).padStart(6, "0")}.png`), framePng(frame, scale));
  }
  console.log(`${frames.length} frames in ${until} ms; wrote ${chosen.length} to ${out}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
