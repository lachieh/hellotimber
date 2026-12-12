import { readFileSync } from "node:fs";
import {
  checkReplay,
  localGame,
  parseReplay,
  sdk,
  wasmGame,
  type GameKey,
  type GameSession,
} from "@heywood.dev/nokia-games-sdk";
import { describe, expect, it } from "vite-plus/test";
import { DOT_BLINK_MS, DOT_LENGTH_MS, DOT_START, dotTargets, type Point } from "../scripts/bot-dot";
import {
  DOT_BOT,
  DOT_REPLAY_FILE,
  PACKAGE_ROOT,
  dotBot,
  dotManifest,
} from "../scripts/export-packages";
import { dotWasm } from "../src/index";
import { blank, place, rowsOf } from "./support/screen";

const SEED = 44530;
const module = localGame(wasmGame(dotManifest(), dotWasm));

function play(seed = SEED): GameSession {
  return module.start(
    { mode: "", level: 1, choices: {}, seed, topScore: 0, storage: new Uint8Array(0) },
    { game: sdk.GAME_DIGITS },
  );
}

const SQUARE = ["##", "##"];
/** The screen with the dot, and the target while it shows. */
function screen(dot: Point, target?: Point): string[] {
  const grid = place(blank(), SQUARE, dot.x, dot.y);
  return target ? place(grid, SQUARE, target.x, target.y) : grid;
}
const shown = (session: GameSession): string[] => rowsOf(session.frame()!);

/** Presses `key` `times` times at `at` ms. */
function press(session: GameSession, key: GameKey, times: number, at: number): void {
  for (let i = 0; i < times; i++) {
    session.keyDown(key, at);
    session.keyUp(key, at);
  }
}

/** Steps the dot from `from` to `to` at `at` ms, across no edge. */
function walk(session: GameSession, from: Point, to: Point, at: number): void {
  press(session, to.x > from.x ? "6" : "4", Math.abs(to.x - from.x) / 2, at);
  press(session, to.y > from.y ? "8" : "2", Math.abs(to.y - from.y) / 2, at);
}

describe("the module", () => {
  const compiled = new WebAssembly.Module(dotWasm as Uint8Array<ArrayBuffer>);

  it("imports only nokia functions and exports its memory and the four calls", () => {
    expect(WebAssembly.Module.imports(compiled)).toEqual([
      { module: "nokia", name: "random", kind: "function" },
      { module: "nokia", name: "sound", kind: "function" },
      { module: "nokia", name: "over", kind: "function" },
    ]);
    expect(WebAssembly.Module.exports(compiled)).toEqual([
      { name: "memory", kind: "memory" },
      { name: "update", kind: "function" },
      { name: "key_down", kind: "function" },
      { name: "key_up", kind: "function" },
      { name: "draw", kind: "function" },
    ]);
  });
});

describe("Dot", () => {
  it("starts with the dot in the middle, a target at a random even place and a wake at 500 ms", () => {
    const session = play();
    const target = dotTargets(SEED)(DOT_START);
    expect(target).toEqual({ x: 82, y: 2 });
    expect(shown(session)).toEqual(screen({ x: 42, y: 24 }, target));
    expect(session.wake()).toBe(500);
    expect(session.drain()).toEqual([]);
    expect(session.failure).toBeUndefined();

    const other = play(1);
    expect(shown(other)).toEqual(screen(DOT_START, dotTargets(1)(DOT_START)));
    expect(shown(other)).not.toEqual(shown(session));
  });

  it("moves 2 px per key-down on 2, 4, 6 and 8, and keeps the wake", () => {
    const session = play();
    const target = dotTargets(SEED)(DOT_START);
    const moves: [GameKey, Point][] = [
      ["6", { x: 44, y: 24 }],
      ["8", { x: 44, y: 26 }],
      ["4", { x: 42, y: 26 }],
      ["4", { x: 40, y: 26 }],
      ["2", { x: 40, y: 24 }],
      ["2", { x: 40, y: 22 }],
    ];
    moves.forEach(([key, dot], index) => {
      const at = 100 + index * 50;
      session.keyDown(key, at);
      expect(shown(session), `${key} down`).toEqual(screen(dot, target));
      session.keyUp(key, at + 20);
      expect(shown(session), `${key} up`).toEqual(screen(dot, target));
      expect(session.wake()).toBe(500);
    });
    expect(session.failure).toBeUndefined();
  });

  it("ignores every other key", () => {
    const session = play();
    const before = shown(session);
    for (const key of ["0", "1", "3", "5", "7", "9", "*", "#", "up", "down"] as const) {
      session.keyDown(key, 100);
      session.keyUp(key, 100);
    }
    expect(shown(session)).toEqual(before);
    expect(session.wake()).toBe(500);
    expect(session.drain()).toEqual([]);
    expect(session.failure).toBeUndefined();
  });

  it("wraps at each edge", () => {
    // Seed 1's first target is off the middle row and column, so the dot passes none on the way.
    const target = dotTargets(1)(DOT_START);
    expect(target.x).not.toBe(DOT_START.x);
    expect(target.y).not.toBe(DOT_START.y);
    const session = play(1);

    press(session, "4", 21, 100);
    expect(shown(session)).toEqual(screen({ x: 0, y: 24 }, target));
    press(session, "4", 1, 100);
    expect(shown(session)).toEqual(screen({ x: 82, y: 24 }, target));
    press(session, "6", 1, 100);
    expect(shown(session)).toEqual(screen({ x: 0, y: 24 }, target));
    press(session, "6", 21, 100);

    press(session, "2", 12, 100);
    expect(shown(session)).toEqual(screen({ x: 42, y: 0 }, target));
    press(session, "2", 1, 100);
    expect(shown(session)).toEqual(screen({ x: 42, y: 46 }, target));
    press(session, "8", 1, 100);
    expect(shown(session)).toEqual(screen({ x: 42, y: 0 }, target));
    expect(session.drain()).toEqual([]);
    expect(session.wake()).toBe(500);
  });

  it("blinks the target: 500 ms on, 500 ms off, a wake each time", () => {
    const session = play();
    const target = dotTargets(SEED)(DOT_START);
    for (let at = DOT_BLINK_MS; at <= 3000; at += DOT_BLINK_MS) {
      session.advance(at - 1);
      const before = shown(session);
      session.advance(at);
      const on = (at / DOT_BLINK_MS) % 2 === 0;
      expect(shown(session), `at ${at}`).toEqual(screen(DOT_START, on ? target : undefined));
      expect(shown(session)).not.toEqual(before);
      expect(session.wake()).toBe(at + DOT_BLINK_MS);
    }
    // A key between two wakes moves the dot and leaves the blink alone.
    session.keyDown("6", 3200);
    expect(shown(session)).toEqual(screen({ x: 44, y: 24 }, target));
    expect(session.wake()).toBe(3500);
  });

  it("sounds, scores and moves the target when the dot reaches it", () => {
    const session = play();
    const place = dotTargets(SEED);
    const first = place(DOT_START);
    walk(session, DOT_START, first, 100);
    expect(session.drain()).toEqual([{ kind: "sound", at: 100, sound: "eat" }]);
    const second = place(first);
    expect(second).not.toEqual(first);
    expect(shown(session)).toEqual(screen(first, second));

    // The target counts while it is blinked off, too.
    session.advance(500);
    expect(shown(session)).toEqual(screen(first));
    walk(session, first, second, 700);
    expect(session.drain()).toEqual([{ kind: "sound", at: 700, sound: "eat" }]);
    const third = place(second);
    expect(shown(session)).toEqual(screen(second));
    session.advance(1000);
    expect(shown(session)).toEqual(screen(second, third));

    session.advance(DOT_LENGTH_MS);
    expect(session.drain()).toEqual([{ kind: "over", at: 30_000, score: 2 }]);
  });

  it("ends at 30 000 ms with the score, and not a wake before", () => {
    const session = play();
    session.advance(DOT_LENGTH_MS - DOT_BLINK_MS);
    expect(session.drain()).toEqual([]);
    expect(session.wake()).toBe(30_000);
    session.advance(DOT_LENGTH_MS - 1);
    expect(session.drain()).toEqual([]);
    session.advance(DOT_LENGTH_MS);
    expect(session.drain()).toEqual([{ kind: "over", at: 30_000, score: 0 }]);
    expect(session.wake()).toBeNull();
    expect(session.failure).toBeUndefined();
  });
});

describe("goldens/dot/bot.replay.txt", () => {
  const replay = parseReplay(readFileSync(PACKAGE_ROOT + DOT_REPLAY_FILE, "utf8"), DOT_REPLAY_FILE);
  const bot = dotBot();

  it("passes through wasmGame, also when the host advances every 17 ms or every ms", () => {
    expect(replay.game).toBe("dot");
    expect(checkReplay(module, replay)?.message).toBeUndefined();
    expect(checkReplay(module, replay, { advanceMs: 17 })?.message).toBeUndefined();
    expect(checkReplay(module, replay, { advanceMs: 1 })?.message).toBeUndefined();
  });

  it("is the bot's game: its keys, a point per target its model reached, over at 30 000 ms", () => {
    expect(replay.start).toMatchObject({ seed: DOT_BOT.seed, topScore: DOT_BOT.topScore });
    expect(replay.until).toBe(30_000);
    expect(replay.input).toEqual(parseReplay(replayWith(bot.input), "bot").input);
    expect(bot.score).toBeGreaterThan(DOT_BOT.topScore);
    expect(replay.effects.at(-1)).toEqual({ kind: "over", at: 30_000, score: bot.score });
    expect(replay.effects.slice(0, -1)).toHaveLength(bot.score);
    for (const effect of replay.effects.slice(0, -1)) {
      expect(effect).toMatchObject({ kind: "sound", sound: "eat" });
    }
  });

  it("crosses an edge, and has keys at the blink's own ms", () => {
    expect(bot.wraps).toBeGreaterThan(0);
    expect(replay.input.some((key) => key.at % DOT_BLINK_MS === 0)).toBe(true);
    expect(replay.input.some((key) => key.at % DOT_BLINK_MS !== 0)).toBe(true);
  });

  it("fails the check when the game does anything else", () => {
    const later = replay.effects.map((effect) =>
      effect.kind === "over" ? { ...effect, score: bot.score + 1 } : effect,
    );
    expect(checkReplay(module, { ...replay, effects: later })?.message).toMatch(/^effect \d+/);
    expect(checkReplay(module, { ...replay, hash: replay.hash ^ 1 })).toBeDefined();
  });

  /** The golden with other keys, as text. */
  function replayWith(input: string): string {
    const text = readFileSync(PACKAGE_ROOT + DOT_REPLAY_FILE, "utf8");
    return text.replace(/^input: .*$/m, `input: ${input}`);
  }
});
