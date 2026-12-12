// Writes `goldens/2048/win.input.txt` (plan 28, Task 12): a game that makes the 2048 tile. The
// greedy bot of `bot-2048.ts` never does (512 at best in 10 000 seeds), so this player looks
// ahead: the session's generator is seeded, so it knows every tile that will spawn, and at each
// turn it searches DEPTH moves on with the real spawns. It stops once the win blink has run.
// The recorder (`replays`) then records `win.replay.txt` from the input like any other.
//
//   mise exec -- vp run @heywood.dev/nokia-games#win-input
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRandom } from "@heywood.dev/nokia-games-sdk";
import { move, spawn, start, type Direction, type State2048 } from "../src/2048/engine";
import { BLINK_MS, BLINK_TOGGLES } from "../src/2048/game";
import { DIGIT_KEYS } from "./bot-2048";
import { GOLDENS_DIR, inputText, parseInput } from "./record-replays";

export const WIN_FILE = "win.input.txt";
/** After the spawn's wake (100 ms), so every key finds its tile landed. */
const EVERY_MS = 150;
const DEPTH = 5;
const SIZE = 4;
const DIRECTIONS: readonly Direction[] = ["down", "left", "right", "up"];
/** mulberry32's step: the generator after `k` draws is `createRandom(seed + k * STEP)`. */
const STEP = 0x6d2b79f5;
/** Two draws per spawn: the cell, then the value. */
const DRAWS_PER_SPAWN = 2;

/** The cells in a snake from the bottom-left corner, heaviest first. */
const SNAKE: readonly number[] = [12, 13, 14, 15, 11, 10, 9, 8, 4, 5, 6, 7, 3, 2, 1, 0];

interface Position {
  readonly state: State2048;
  /** The draws made so far. */
  readonly draws: number;
}

const randomAfter = (seed: number, draws: number) => createRandom((seed + draws * STEP) >>> 0);

/** `position` after `direction` and its spawn, or undefined when the move changes nothing. */
function step(seed: number, position: Position, direction: Direction): Position | undefined {
  const result = move(position.state, direction);
  if (!result.changed) return undefined;
  return {
    state: spawn(result.state, randomAfter(seed, position.draws)),
    draws: position.draws + DRAWS_PER_SPAWN,
  };
}

/** Large tiles along the snake, and room to move. */
function value(state: State2048): number {
  if (state.over) return -1e12;
  let total = 0;
  let weight = 1;
  for (let i = SNAKE.length - 1; i >= 0; i--) {
    total += weight * 2 ** state.cells[SNAKE[i]!]!;
    weight *= 2.5;
  }
  const empty = state.cells.filter((cell) => cell === 0).length;
  return total * (1 + empty / 8);
}

function best(seed: number, position: Position, depth: number): number {
  if (position.state.won) return 1e15 + depth;
  if (depth === 0 || position.state.over) return value(position.state);
  let top = -Infinity;
  for (const direction of DIRECTIONS) {
    const next = step(seed, position, direction);
    if (next !== undefined) top = Math.max(top, best(seed, next, depth - 1));
  }
  return top;
}

/** The keys of a won game from `seed` and the ms of the winning key, or undefined if it loses. */
export function winRun(seed: number): { input: string; wonAt: number; score: number } | undefined {
  let position: Position = {
    state: start(SIZE, createRandom(seed)),
    draws: 2 * DRAWS_PER_SPAWN,
  };
  const tokens: string[] = [];
  let at = 0;
  while (!position.state.over) {
    at += EVERY_MS;
    let chosen: { direction: Direction; next: Position; worth: number } | undefined;
    for (const direction of DIRECTIONS) {
      const next = step(seed, position, direction);
      if (next === undefined) continue;
      const worth = best(seed, next, DEPTH - 1);
      if (chosen === undefined || worth > chosen.worth) chosen = { direction, next, worth };
    }
    if (chosen === undefined) return undefined;
    tokens.push(`${at}:${DIGIT_KEYS[chosen.direction]}`);
    position = chosen.next;
    if (position.state.won) {
      return { input: tokens.join(" "), wonAt: at, score: position.state.score };
    }
  }
  return undefined;
}

/** The input file of the first seed from 1 whose game is won. */
export function winInput(): string {
  for (let seed = 1; seed <= 100; seed++) {
    const run = winRun(seed);
    if (run === undefined) continue;
    const header = [
      "game-replay 1",
      "game: 2048",
      `seed: ${seed}`,
      "level: 1",
      "mode:",
      "choices: board=0",
      "top-score: 0",
      "storage:",
      `input: ${run.input}`,
      `until: ${run.wonAt + BLINK_MS * BLINK_TOGGLES + 500}`,
      `note: a bot that knows the spawns (${DEPTH} moves ahead) every ${EVERY_MS} ms, seed ${seed}: the 2048 tile at ${run.wonAt} ms with score ${run.score}, then the whole win blink.`,
      "",
    ].join("\n");
    return inputText(parseInput(header, WIN_FILE));
  }
  throw new Error("No seed from 1 to 100 wins.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(GOLDENS_DIR + WIN_FILE, winInput());
  console.log(`wrote goldens/2048/${WIN_FILE}`);
}
