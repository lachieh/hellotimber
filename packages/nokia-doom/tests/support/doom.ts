// A Doom session under `localGame`, with the module's debug exports beside it: the session is
// what a host has, the exports are how a test sees the player.
import { existsSync, readFileSync } from "node:fs";
import {
  GAME_DIGITS,
  localGame,
  wasmGame,
  type GameEffect,
  type GameKey,
  type GameSession,
  type GameStart,
} from "@heywood.dev/nokia-games-sdk";
import { DEFAULT_START } from "../../scripts/session.ts";
import { DOOM_MANIFEST, DOOM_WASM_URL } from "../../src/index.ts";

/** The module holds the WAD, so it is built, not committed (plan 34 D5). */
export const BUILT = existsSync(DOOM_WASM_URL);

/** A suite's name, with why it is skipped when the module is absent. */
export function suiteName(name: string): string {
  return BUILT
    ? name
    : `${name} (skipped: dist/doom.wasm is absent; run \`vp run @heywood.dev/nokia-doom#build\`)`;
}

export function doomWasm(): Uint8Array {
  return BUILT ? new Uint8Array(readFileSync(DOOM_WASM_URL)) : new Uint8Array(0);
}

/** What `debug_state` answers, in its order (platform/debug.c). */
const STATE = [
  "x",
  "y",
  "angle",
  "health",
  "readyWeapon",
  "pendingWeapon",
  "bullets",
  "useDown",
  "automap",
  "map",
  "skill",
  "gameState",
  "playerState",
  "monsters",
] as const;
export type DoomState = (typeof STATE)[number];

/** The engine's values the tests name. */
export const WEAPON = { fist: 0, pistol: 1, shotgun: 2, none: 10 } as const;
export const GAME_STATE = { level: 0, intermission: 1, finale: 2 } as const;
/** A map unit in the engine's 16.16 fixed point. */
export const UNIT = 65536;
/** The session ms of tic `n`. */
export const ticMs = (tic: number): number => Math.ceil((tic * 1000) / 35);

interface DebugExports {
  readonly memory: WebAssembly.Memory;
  debug_state(what: number): number;
  debug_kills(): number;
  debug_arm(): void;
  debug_hurt(damage: number): void;
  debug_massacre(): number;
  debug_exit(secret: number): void;
}

export interface Doom {
  readonly session: GameSession;
  readonly debug: DebugExports;
  /** Every effect so far, in order. */
  readonly effects: GameEffect[];
  state(name: DoomState): number;
  /** Runs every tic due by `ms`. */
  run(ms: number): void;
  down(key: GameKey, ms: number): void;
  up(key: GameKey, ms: number): void;
  /** Down at `ms`, up three tics later: every tap reaches at least one tic. */
  tap(key: GameKey, ms: number): void;
  /** The `over` effect, once the session has ended. */
  over(): Extract<GameEffect, { kind: "over" }> | undefined;
}

let game: ReturnType<typeof localGame> | undefined;

/** Starts a session (skill 3 on E1M1 unless `start` says otherwise) and keeps its instance. */
export function startDoom(start: Partial<GameStart> = {}): Doom {
  game ??= localGame(wasmGame(DOOM_MANIFEST, doomWasm()));
  // The SDK keeps the instance to itself: take it as it is made.
  const Instance = WebAssembly.Instance;
  let instance: WebAssembly.Instance | undefined;
  WebAssembly.Instance = function (module: WebAssembly.Module, imports?: WebAssembly.Imports) {
    return (instance = new Instance(module, imports));
  } as unknown as typeof WebAssembly.Instance;
  let session: GameSession;
  try {
    session = game.start({ ...DEFAULT_START, ...start }, { game: GAME_DIGITS });
  } finally {
    WebAssembly.Instance = Instance;
  }
  const debug = instance!.exports as unknown as DebugExports;
  const effects: GameEffect[] = [];

  const check = (): void => {
    if (session.failure !== undefined) throw new Error(`doom failed: ${session.failure}`);
    effects.push(...session.drain());
  };
  check();
  const doom: Doom = {
    session,
    debug,
    effects,
    state: (name) => debug.debug_state(STATE.indexOf(name)),
    run(ms) {
      session.advance(ms);
      check();
    },
    down(key, ms) {
      session.keyDown(key, ms);
      check();
    },
    up(key, ms) {
      session.keyUp(key, ms);
      check();
    },
    tap(key, ms) {
      doom.down(key, ms);
      doom.up(key, ms + 86);
    },
    over: () => effects.find((effect) => effect.kind === "over"),
  };
  return doom;
}
