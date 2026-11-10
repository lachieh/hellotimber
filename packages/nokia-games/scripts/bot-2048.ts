// A deterministic 2048 player for replay goldens (plan 28, Task 6): a greedy corner bot. At each
// turn it presses the first of down, left, right, up that changes the board, until no move is
// left. It follows the game on its own copy of the engine, fed by the same seeded generator, so
// its keys are a pure function of the options.
import { createRandom, type GameKey } from "@hellotimber/nokia-games-sdk";
import { move, spawn, start, type BoardSize, type Direction } from "../src/2048/engine";
import { LOSS_HOLD_MS, SPAWN_MS } from "../src/2048/game";

const PREFERENCE: readonly Direction[] = ["down", "left", "right", "up"];

export type BotKeys = Readonly<Record<Direction, GameKey>>;

export const DIGIT_KEYS: BotKeys = { up: "2", down: "8", left: "4", right: "6" };
/** The scroll keys for up and down; left and right have only their digits. */
export const SCROLL_KEYS: BotKeys = { up: "up", down: "down", left: "4", right: "6" };

export interface BotOptions {
  readonly seed: number;
  readonly size: BoardSize;
  /** The session ms between key presses. */
  readonly everyMs: number;
  readonly keys?: BotKeys;
}

export interface BotRun {
  /** The keys in a replay's `input` form: each a press and release at one ms. */
  readonly input: string;
  /** The session ms of the game's `over`. */
  readonly until: number;
  readonly score: number;
  /** The largest tile's value. */
  readonly best: number;
}

/** One game played to its end. */
export function botRun(options: BotOptions): BotRun {
  const { seed, size, everyMs, keys = DIGIT_KEYS } = options;
  const random = createRandom(seed);
  const tokens: string[] = [];
  let state = start(size, random);
  let at = 0;
  while (!state.over) {
    at += everyMs;
    for (const direction of PREFERENCE) {
      const result = move(state, direction);
      if (!result.changed) continue;
      tokens.push(`${at}:${keys[direction]}`);
      // The game spawns at its wake or at the next key, whichever is first: the same draws.
      state = spawn(result.state, random);
      break;
    }
  }
  return {
    input: tokens.join(" "),
    // No key follows the last, so the spawn that lost was its wake's, and the board then stands.
    until: at + SPAWN_MS + LOSS_HOLD_MS,
    score: state.score,
    best: 2 ** Math.max(...state.cells),
  };
}
