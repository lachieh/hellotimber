/**
 * 2048 as an SDK game (plan 28, "2048 on the 84×48 LCD"): the engine's rules on the session
 * clock. Between moves the game sleeps. It keeps at most three deadlines (the pending spawn, the
 * next toggle of the win blink, the end after a loss) and every call that changes one returns the
 * earliest.
 */

import type {
  GameContext,
  GameInstance,
  GameKey,
  GameManifest,
  GameSdk,
  GameSplash,
  GameWake,
} from "@hellotimber/nokia-games-sdk";
import { move, spawn, start, type BoardSize, type Direction, type State2048 } from "./engine";
import { draw2048 } from "./view";

/** A move's new tile appears this long after it, so the spawn is seen. */
export const SPAWN_MS = 100;
/** The first 2048 tile alternates filled and outline: ten toggles, 2 s, ending filled. */
export const BLINK_MS = 200;
export const BLINK_TOGGLES = 10;
export const WIN_NOTES: readonly { readonly hz: number; readonly ms: number }[] = [
  { hz: 1319, ms: 80 },
  { hz: 1568, ms: 80 },
  { hz: 2093, ms: 80 },
];
/** A lost board stands this long before the shell's game-over, which also lets the crash sound. */
export const LOSS_HOLD_MS = 2000;
export const LOSS_VIBRATE_MS = 480;

const DIRECTIONS: Readonly<Partial<Record<GameKey, Direction>>> = {
  "2": "up",
  up: "up",
  "8": "down",
  down: "down",
  "4": "left",
  "6": "right",
};

/** The `Board` choice's options, by index. */
const BOARDS: readonly BoardSize[] = [4, 3];

export function manifest2048(splash: GameSplash): GameManifest {
  return {
    sdk: 1,
    keyboard: {
      key: {
        ArrowUp: "2",
        ArrowDown: "8",
        ArrowLeft: "4",
        ArrowRight: "6",
        Escape: "c",
        Backspace: "c",
        Enter: "navi",
      },
      code: {
        Numpad7: "1",
        Numpad8: "2",
        Numpad9: "3",
        Numpad4: "4",
        Numpad5: "5",
        Numpad6: "6",
        Numpad1: "7",
        Numpad2: "8",
        Numpad3: "9",
        Numpad0: "0",
      },
    },
    id: "2048",
    name: "2048",
    splash,
    menu: [
      { kind: "play", slug: "new-game", label: "New game" },
      {
        kind: "choice",
        slug: "board",
        label: "Board",
        options: BOARDS.map((size) => `${size}x${size}`),
        initial: 0,
      },
      { kind: "top-score" },
      {
        kind: "instructions",
        pages: [
          "Slide the tiles with keys 2, 4, 6 and 8. Two tiles of the same number merge into one.",
          "Make a 2048 tile to win. The game ends when no tile can move.",
        ],
      },
    ],
    suspend: true,
    scores: true,
    storageBytes: 0,
  };
}

/**
 * One game. `board` replaces the two opening spawns with a given position (tests); it must have
 * a move left and no spawn pending.
 */
export function create2048(sdk: GameSdk, ctx: GameContext, board?: State2048): GameInstance {
  const size = BOARDS[ctx.start.choices.board ?? 0] ?? 4;
  const random = (): number => ctx.random();
  let state: State2048 | undefined;
  let spawnAt: number | null = null;
  let blinkAt: number | null = null;
  let blinkLeft = 0;
  let winOutline = false;
  let overAt: number | null = null;

  /** The delay to the earliest deadline, or null: sleep until a key. */
  function wake(nowMs: number): GameWake {
    let next: number | null = null;
    for (const at of [spawnAt, blinkAt, overAt]) {
      if (at !== null && (next === null || at < next)) next = at;
    }
    return next === null ? null : next - nowMs;
  }

  /** The pending tile appears. If it leaves no move, the game is lost. */
  function land(pending: State2048, nowMs: number): State2048 {
    const landed = spawn(pending, random);
    spawnAt = null;
    if (landed.over) {
      ctx.sound("crash");
      ctx.vibrate(LOSS_VIBRATE_MS);
      overAt = nowMs + LOSS_HOLD_MS;
    }
    return landed;
  }

  return {
    update(nowMs) {
      if (state === undefined) {
        state = board ?? start(size, random);
        return null;
      }
      if (overAt !== null && nowMs >= overAt) {
        overAt = null;
        ctx.over(state.score);
        return null;
      }
      if (spawnAt !== null && nowMs >= spawnAt) state = land(state, nowMs);
      if (blinkAt !== null && nowMs >= blinkAt) {
        winOutline = !winOutline;
        blinkLeft--;
        blinkAt = blinkLeft > 0 ? blinkAt + BLINK_MS : null;
      }
      return wake(nowMs);
    },

    keyDown(key, nowMs) {
      const direction = DIRECTIONS[key];
      if (direction === undefined || state === undefined || state.over) return undefined;
      // A key that arrives before the spawn's wake spawns first, then moves.
      const early = state.pendingSpawn;
      if (early) {
        state = land(state, nowMs);
        if (state.over) return wake(nowMs);
      }
      const result = move(state, direction);
      if (!result.changed) return early ? wake(nowMs) : undefined;

      state = result.state;
      spawnAt = nowMs + SPAWN_MS;
      // A move ends the win blink with the tile filled.
      blinkAt = null;
      winOutline = false;
      if (result.merged) ctx.sound("eat");
      if (result.won) {
        ctx.sound({ notes: WIN_NOTES });
        blinkLeft = BLINK_TOGGLES;
        blinkAt = nowMs + BLINK_MS;
      }
      return wake(nowMs);
    },

    draw(screen) {
      if (state === undefined) return;
      draw2048(sdk, screen, {
        state,
        topScore: Math.max(ctx.start.topScore, state.score),
        winOutline,
      });
    },
  };
}
