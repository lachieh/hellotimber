// Records the replay golden (plan 34 Task 5): plays the session below on the built module through
// the SDK's `recording()` and writes its `game-replay 1` text to `replays/`.
//
//   mise exec -- vp run @heywood.dev/nokia-doom#replay
//
// The golden holds what the game did, exactly: every effect, the frame standing at each
// checkpoint and a hash over every frame drawn. Any change to what the module draws or sounds (the
// LCD's constants, the HUD, the keys) changes it: run this again, read the diff and commit the file.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { GameModule, GameStart } from "@heywood.dev/nokia-games-sdk";
import { DOOM_MANIFEST, DOOM_WASM_URL } from "../src/index.ts";
import { loadSdk, type Sdk } from "./sdk.ts";
import { DEFAULT_START, parseKeys } from "./session.ts";

/** The command that writes the golden again, for the messages that ask for it. */
export const REPLAY_COMMAND = "mise exec -- vp run @heywood.dev/nokia-doom#replay";

export interface ReplaySource {
  readonly file: URL;
  readonly start: GameStart;
  /** The keys, in the replay syntax; each line is a stretch of the session. */
  readonly keys: readonly string[];
  readonly until: number;
  readonly note: string;
}

/**
 * Thirty seconds of E1M1 at skill 3. The times were found by playing: a change to how the player
 * moves sends these keys somewhere else, and the golden's effects then say so.
 */
export const E1M1_REPLAY: ReplaySource = {
  file: new URL("../replays/e1m1.replay", import.meta.url),
  start: { ...DEFAULT_START, choices: { map: 0 } },
  keys: [
    // Out of the first room, forward and to the right, into the corridor on its north side.
    "100:2+ 600:3+ 1300:3- 2400:2-",
    // A right turn to the east, up to the computer room's door, and use: it opens.
    "2700:6+ 3150:6- 3400:2+ 4000:2- 4200:0",
    // Through the door. Two zombiemen stand on the platform ahead: three seconds of fire, and
    // one of them falls.
    "5400:2+ 6100:2- 6500:5+ 9500:5-",
    // A look left and right while the other one shoots (the first hit: the damage flash), then
    // across the room, a sidestep and a step back.
    "10000:4+ 10500:4- 11000:6+ 11800:6- 12200:4+ 12500:4-",
    "12800:2+ 14300:2- 14500:1+ 15000:1- 15300:8+ 15700:8-",
    // The fist (next weapon) and a punch, the pistol again (previous weapon) and two taps of fire.
    "16000:# 17200:5 18000:up 19200:5 19800:5",
    // A turn to the south, on to the wall, and two seconds of fire, under fire.
    "20400:6+ 20800:6- 21000:2+ 22600:2- 23000:5+ 25000:5-",
    // The automap, a turn while it shows, the view again, next weapon, and use on nothing.
    "25500:*+ 25700:*- 26500:4+ 27000:4- 27500:* 28200:down 29000:0",
  ],
  until: 30_000,
  note: "E1M1, skill 3: the first room, the corridor, a door, two zombiemen (one dies, one hits), the fist, the automap",
};

/**
 * Plays `source` as a host would, through `recording(module)`, and returns the text of what the
 * game did. `module` answers at once, as `localGame` does.
 */
export function recordSource(sdk: typeof Sdk, module: GameModule, source: ReplaySource): string {
  const recorder = sdk.recording(module);
  const session = recorder.start(source.start, { game: sdk.GAME_DIGITS });
  const keys = parseKeys(source.keys.join(" "));
  try {
    for (let next = 0; ; ) {
      const key = keys[next];
      const at = Math.min(key?.at ?? Infinity, session.wake() ?? Infinity, source.until);
      // At one ms the wake runs before the key, as a replay plays them.
      if (session.wake() === at || key?.at !== at) session.advance(at);
      else {
        next++;
        if (key.down) session.keyDown(key.key, at);
        else session.keyUp(key.key, at);
      }
      if (session.failure !== undefined) {
        throw new Error(`doom failed at ${at} ms: ${session.failure}`);
      }
      if (at === source.until && keys[next] === undefined) break;
      if (session.drain().some((effect) => effect.kind === "over")) break;
    }
  } finally {
    session.dispose();
  }
  const replay = sdk.parseReplay(recorder.lastReplay()!);
  return sdk.serializeReplay({ ...replay, note: source.note });
}

async function main(): Promise<void> {
  let wasm: Uint8Array;
  try {
    wasm = new Uint8Array(readFileSync(DOOM_WASM_URL));
  } catch {
    throw new Error("dist/doom.wasm is absent: run `vp run @heywood.dev/nokia-doom#build` first");
  }
  const sdk = await loadSdk();
  const source = E1M1_REPLAY;
  const text = recordSource(sdk, sdk.localGame(sdk.wasmGame(DOOM_MANIFEST, wasm)), source);
  const file = fileURLToPath(source.file);
  let before: string | undefined;
  try {
    before = readFileSync(file, "utf8");
  } catch {
    // The first recording.
  }
  const replay = sdk.parseReplay(text);
  const summary = `${replay.until} ms, ${replay.input.length} key events, ${replay.effects.length} effects, ${replay.frames.length} frames, ${Buffer.byteLength(text)} bytes`;
  if (before === text) {
    console.log(`replays/e1m1.replay is what the module does (${summary})`);
    return;
  }
  mkdirSync(resolve(file, ".."), { recursive: true });
  writeFileSync(file, text);
  console.log(`wrote replays/e1m1.replay (${summary}): read its diff and commit it`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
