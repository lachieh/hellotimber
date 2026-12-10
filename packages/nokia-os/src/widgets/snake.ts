// Snake II's game screen (plan 23 Task 10): the session around the pure engine. It ticks the
// engine at the level's captured period (D2, D6), runs the grace and the death blink, stamps the
// engine's cues with the kernel time (D8), suspends to the game menu on Navi or C (H15, D10) and
// ends in the game-over screen (D13), writing a new top score (D9).
import type { PhoneKey } from "@hellotimber/phone-core";
import type { SnakeModel } from "@hellotimber/nokia-kit/ui/display/widgets";
import type { StockGames } from "../firmware/features/games";
import type { StockSettings } from "../firmware/settings";
import { SNAKE_LEVEL } from "../firmware/snake-level";
import {
  blinkSnake,
  newSnakeGame,
  snakeKey,
  snakeRender,
  stepSnake,
} from "@hellotimber/nokia-kit/apps/games/snake/engine";
import type { SnakeState } from "@hellotimber/nokia-kit/apps/games/snake/model";
import {
  GAME_CUES,
  SNAKE_DEATH_STEPS,
  SNAKE_FIRST_TICK,
  SNAKE_GRACE_MS,
  SNAKE_PERIODS,
  SNAKE_TOP_SCORE_MS,
} from "@hellotimber/nokia-kit/ui/resources";
import type { Flow, Widget } from "@hellotimber/nokia-kit/ui/widgets/flow";
import { gameOver } from "./game-over";

/** The settings Snake II reads and writes. */
export const SNAKE_SETTINGS = {
  level: SNAKE_LEVEL.key,
  maze: "games/snake/mazes",
  topScore: "games/snake/top-score",
} as const;

/** A game left with Navi or C: its state, and how far its death blink had run. */
export interface SuspendedSnake {
  readonly state: SnakeState;
  readonly death?: { readonly step: number; readonly leftMs: number };
}

export interface SnakeGameOptions {
  readonly games: StockGames;
  readonly settings: StockSettings;
  /** `new`: New game (a fresh game, the suspended one discarded); `continue`: Continue. */
  readonly start: "new" | "continue";
}

type Phase =
  /** Continue: the board stands until a key (Task 0 C8). */
  | { readonly kind: "waiting"; readonly death?: SuspendedSnake["death"] }
  /** The next engine step is `leftMs` away. */
  | { readonly kind: "playing"; leftMs: number }
  /** Death step `step` of SNAKE_DEATH_STEPS (or, past them, the top score's write) ends in `leftMs`. */
  | { readonly kind: "dying"; step: number; leftMs: number };

export const SNAKE_KEYBOARD = {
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
    NumpadMultiply: "*",
    NumpadAdd: "#",
  },
} as const;

class SnakeGameWidget implements Widget {
  readonly keyboard = SNAKE_KEYBOARD;
  readonly #games: StockGames;
  readonly #settings: StockSettings;
  #state: SnakeState;
  #phase: Phase;
  /** A ring interrupted the game: it suspends when the flow resumes. */
  #suspended = false;
  /** The last model and the state it shows. */
  #model: { readonly state: SnakeState; readonly model: SnakeModel } | undefined;
  /** The game ended with a new top score (written when the death steps end). */
  #topScore = false;
  /** The phone's events when the game opened (plan 21: a new one suspends it). */
  readonly #events: number;

  constructor({ games, settings, start }: SnakeGameOptions) {
    this.#games = games;
    this.#settings = settings;
    this.#events = games.events?.() ?? 0;
    if (start === "continue") {
      const suspended = games.suspended.snake as SuspendedSnake | undefined;
      if (suspended === undefined) throw new Error("Continue without a suspended Snake II game.");
      this.#state = suspended.state;
      this.#phase = {
        kind: "waiting",
        ...(suspended.death === undefined ? {} : { death: suspended.death }),
      };
    } else {
      const level = settings.number(SNAKE_SETTINGS.level);
      this.#state = newSnakeGame({
        level,
        maze: settings.choice(SNAKE_SETTINGS.maze) ?? 0,
        seed: games.seed(),
      });
      this.#phase = { kind: "playing", leftMs: tickTable(SNAKE_FIRST_TICK, level) };
    }
    delete games.suspended.snake;
  }

  render(): SnakeModel {
    // The same model while the state stands (the flow repaints only a new one).
    if (this.#model?.state !== this.#state) {
      this.#model = {
        state: this.#state,
        model: { kind: "snake", board: snakeRender(this.#state) },
      };
    }
    return this.#model.model;
  }

  onKeyDown(key: PhoneKey, flow: Flow): void {
    if (key === "navi" || key === "c") {
      this.#suspend(flow);
      return;
    }
    const phase = this.#phase;
    if (phase.kind === "dying") return;
    this.#state = snakeKey(this.#state, key);
    if (phase.kind !== "waiting") return;
    // Continue: the first key resumes; the next step comes one period after it (C8).
    this.#phase =
      phase.death === undefined
        ? { kind: "playing", leftMs: this.#period() }
        : { kind: "dying", ...phase.death };
  }

  tick(dtMs: number, flow: Flow): void {
    // Plan 22: a call interrupted the game (onInterrupted); plan 21: an alert fell due.
    if (this.#suspended || (this.#games.events?.() ?? 0) !== this.#events) {
      this.#suspend(flow);
      return;
    }
    let left = dtMs;
    // Until the time left falls inside the current phase (a phase ending exactly now ends now).
    for (;;) {
      const phase = this.#phase;
      if (phase.kind === "waiting") return;
      const fireworksIn = this.#fireworksIn(phase);
      if (fireworksIn !== undefined && fireworksIn <= left && fireworksIn <= phase.leftMs) {
        phase.leftMs -= fireworksIn;
        left -= fireworksIn;
        this.#games.cues.cue({ kind: "top-score" }, this.#games.now() - left);
        continue;
      }
      if (left < phase.leftMs) {
        phase.leftMs -= left;
        return;
      }
      left -= phase.leftMs;
      // The event happened `left` ms before now.
      if (phase.kind === "playing") this.#step(this.#games.now() - left);
      else if (!this.#blink(phase, flow)) return;
    }
  }

  #period(): number {
    return tickTable(SNAKE_PERIODS, this.#state.level);
  }

  /** One engine step: the next after a period, the grace after a blocked step (H6). */
  #step(atMs: number): void {
    const { state, cues, events } = stepSnake(this.#state);
    this.#state = state;
    for (const cue of cues) this.#games.cues.cue(cue, atMs);
    if (events.some((e) => e.kind === "died")) {
      this.#state = blinkSnake(this.#state);
      this.#phase = { kind: "dying", step: 0, leftMs: SNAKE_DEATH_STEPS[0]!.durationMs };
    } else {
      const crashed = events.some((e) => e.kind === "crashed");
      this.#phase = { kind: "playing", leftMs: crashed ? SNAKE_GRACE_MS : this.#period() };
    }
  }

  /**
   * How long until a new top score's fireworks tune (plan 16 D13): it starts
   * `GAME_CUES.topScoreAfterCrashMs` after the crash, 21 ms before the death steps end (Task 0,
   * `sound/game/snake-top-score`). Derived from the death's progress, so a suspended death cues
   * it once, at the same point. Undefined when nothing is due.
   */
  #fireworksIn(phase: Phase): number | undefined {
    if (phase.kind !== "dying" || phase.step >= SNAKE_DEATH_STEPS.length) return undefined;
    if ((this.#state.score & 0xffff) <= this.#settings.number(SNAKE_SETTINGS.topScore)) {
      return undefined;
    }
    let elapsed = SNAKE_DEATH_STEPS[phase.step]!.durationMs - phase.leftMs;
    for (let i = 0; i < phase.step; i++) elapsed += SNAKE_DEATH_STEPS[i]!.durationMs;
    const due = GAME_CUES.topScoreAfterCrashMs - elapsed;
    return due > 0 ? due : undefined;
  }

  /**
   * The end of a death step: the next one, or the game-over screen. A new top score is written
   * when the steps end, and its fireworks screen comes SNAKE_TOP_SCORE_MS later (H14). False
   * once over.
   */
  #blink(phase: Extract<Phase, { kind: "dying" }>, flow: Flow): boolean {
    const next = phase.step + 1;
    const step = SNAKE_DEATH_STEPS[next];
    if (step !== undefined) {
      this.#state = blinkSnake(this.#state);
      this.#phase = { kind: "dying", step: next, leftMs: step.durationMs };
      return true;
    }
    const score = this.#state.score & 0xffff;
    const topScore = score > this.#settings.number(SNAKE_SETTINGS.topScore);
    if (next === SNAKE_DEATH_STEPS.length && topScore) {
      this.#settings.setNumber(SNAKE_SETTINGS.topScore, score);
      this.#phase = { kind: "dying", step: next, leftMs: SNAKE_TOP_SCORE_MS };
      this.#topScore = true;
      return true;
    }
    flow.replace(
      gameOver({
        ending: { kind: this.#topScore ? "top-score" : "score", score: String(score) },
        select: "new-game",
        games: this.#games,
      }),
    );
    return false;
  }

  /** Navi or C: the game menu opens on Continue, on the top row (H15, D10). */
  /**
   * Plan 22 (Task 0 I): a ring suspends the game, as Navi or C does; the game menu shows once the
   * call leaves the screen (the flow resumes then).
   */
  interrupted(): void {
    this.#suspended = true;
  }

  #suspend(flow: Flow): void {
    const phase = this.#phase;
    const death =
      phase.kind === "dying"
        ? { step: phase.step, leftMs: phase.leftMs }
        : phase.kind === "waiting"
          ? phase.death
          : undefined;
    const suspended: SuspendedSnake = {
      state: this.#state,
      ...(death === undefined ? {} : { death }),
    };
    this.#games.suspended.snake = suspended;
    flow.back(1, { select: "continue", row: "top" });
  }
}

function tickTable(table: Readonly<Record<number, number>>, level: number): number {
  const ms = table[level];
  if (ms === undefined) throw new Error(`No Snake II timing for level ${level}.`);
  return ms;
}

export function snakeGame(options: SnakeGameOptions): Widget {
  return new SnakeGameWidget(options);
}
