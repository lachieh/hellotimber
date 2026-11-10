// A deterministic Dot player for its replay golden (plan 28, Task 9). It follows the game on its
// own model of `examples/dot/dot.wat`, fed by the same seeded generator, and steps the dot to the
// target by the shorter way round each axis, so its path wraps at the edges.
import { createRandom } from "@hellotimber/nokia-games-sdk";

export const DOT_WIDTH = 84;
export const DOT_HEIGHT = 48;
export const DOT_STEP = 2;
export const DOT_START = { x: 42, y: 24 } as const;
export const DOT_BLINK_MS = 500;
export const DOT_LENGTH_MS = 30_000;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The game's target positions in order, given where the dot is when each is placed. */
export function dotTargets(seed: number): (dot: Point) => Point {
  const random = createRandom(seed);
  return (dot) => {
    for (;;) {
      const x = (random() % (DOT_WIDTH / DOT_STEP)) * DOT_STEP;
      const y = (random() % (DOT_HEIGHT / DOT_STEP)) * DOT_STEP;
      if (x !== dot.x || y !== dot.y) return { x, y };
    }
  };
}

export interface DotBotRun {
  /** The keys in a replay's `input` form: each a press and release at one ms. */
  readonly input: string;
  /** The session ms of the game's `over`. */
  readonly until: number;
  readonly score: number;
  /** How many keys took the dot over an edge. */
  readonly wraps: number;
}

/** `from` one step along an axis of `size`, the shorter way round to `to`; forward on a tie. */
function step(from: number, to: number, size: number): number {
  const forward = (to - from + size) % size;
  return (from + (forward <= size - forward ? DOT_STEP : size - DOT_STEP)) % size;
}

/** One game: a key every `everyMs` until the game's end. */
export function dotBotRun(seed: number, everyMs: number): DotBotRun {
  const place = dotTargets(seed);
  const tokens: string[] = [];
  let dot: Point = DOT_START;
  let target = place(dot);
  let score = 0;
  let wraps = 0;
  for (let at = everyMs; at < DOT_LENGTH_MS; at += everyMs) {
    const next =
      dot.x !== target.x
        ? { x: step(dot.x, target.x, DOT_WIDTH), y: dot.y }
        : { x: dot.x, y: step(dot.y, target.y, DOT_HEIGHT) };
    const key =
      next.x !== dot.x
        ? next.x === (dot.x + DOT_STEP) % DOT_WIDTH
          ? "6"
          : "4"
        : next.y === (dot.y + DOT_STEP) % DOT_HEIGHT
          ? "8"
          : "2";
    if (Math.abs(next.x - dot.x) > DOT_STEP || Math.abs(next.y - dot.y) > DOT_STEP) wraps++;
    tokens.push(`${at}:${key}`);
    dot = next;
    if (dot.x === target.x && dot.y === target.y) {
      score++;
      target = place(dot);
    }
  }
  return { input: tokens.join(" "), until: DOT_LENGTH_MS, score, wraps };
}
