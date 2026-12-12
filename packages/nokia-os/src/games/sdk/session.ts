// The game screen of an SDK game (plan 28 D4-D6, D10): the widget that drives one `GameSession`
// on the kernel clock. It keeps the session time (whole kernel ms played, standing while the game
// is suspended), forwards the game keys with it, calls `advance` when the game's wake falls due,
// shows the session's newest frame, plays its effects through the games' cue sink and writes its
// saves. Navi and C suspend the game (or quit one that does not suspend); `over` and a failure
// hand the screen to the stock end screens.
import type { PhoneKey } from "@heywood.dev/phone-core";
import {
  MAX_SESSION_MS,
  type GameEffect,
  type GameFonts,
  type GameKey,
  type GameManifest,
  type GameModule,
  type GameSession,
  type GameStart,
} from "@heywood.dev/nokia-games-sdk";
import {
  GAME_FRAME_BYTES,
  gameFrame,
  type GameFrameModel,
} from "@heywood.dev/nokia-kit/ui/display/widgets/game-frame";
import { timelineById } from "@heywood.dev/nokia-kit/ui/timelines";
import type { Flow, Widget } from "@heywood.dev/nokia-kit/ui/widgets/flow";
import { note } from "@heywood.dev/nokia-kit/ui/widgets/note";
import type { StockEeprom } from "../../firmware/eeprom";
import type { StockGames } from "../../firmware/features/games";
import { gameOver } from "../../widgets/game-over";
import { STOCK_GAME_FONTS } from "./fonts";
import { CONTINUE_SLUG, newGameSlug, type SdkShell } from "./menu";
import { SdkGameStore } from "./record";

/**
 * The note a failed game shows (D5; not a stock screen): `Game` / `error` with the error icon,
 * in the timeline of `Not allowed` (`tree/04-call-register/4-7-1`, ≈2.9 s).
 */
export const GAME_ERROR_LINES: readonly string[] = ["Game", "error"];
const GAME_ERROR_TIMELINE = "4-7-1";

const GAME_KEYS: ReadonlySet<string> = new Set([
  "up",
  "down",
  "*",
  "#",
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
]);

/**
 * The most session time one tick brings (plan 28 open question 1). A host that stopped ticking
 * (a hidden tab) was not being played, so the session time stands for the rest of the gap, as it
 * does while a game is suspended; one call then never has to catch up more than a second, well
 * inside `WATCHDOG_MS.play`.
 */
export const SESSION_STEP_MAX_MS = 1000;

/** The LCD before a game has drawn, where the host gives no screen to keep. */
const BLANK_FRAME = new Uint8Array(GAME_FRAME_BYTES);

export interface SdkShellOptions {
  /** The phone's EEPROM, holding the `sdk-games` record. */
  readonly eeprom: StockEeprom;
  /** Where the games' sounds and vibrations go, the kernel clock, and the phone's events. */
  readonly games: Pick<StockGames, "cues" | "now" | "events">;
  /** The seed of a New game (a uint32). */
  readonly seed: () => number;
  /**
   * The screen shown now, as a packed frame: a session whose first frame has not arrived keeps
   * it on the LCD (D8). Default: a blank LCD.
   */
  readonly screen?: () => Uint8Array | undefined;
  /** `ctx.fonts` of every session (default: the game digits and the four stock faces). */
  readonly fonts?: GameFonts;
}

/** A phone's shell, and what its power key does to it. */
export interface StockSdkShell extends SdkShell {
  /** Power-off loses every suspended game (standby keeps them). */
  powerOff(): void;
}

/** A game left with Navi or C: its session and the session time it stands at. */
interface SuspendedGame {
  readonly session: GameSession;
  readonly elapsedMs: number;
}

interface ShellState {
  readonly options: SdkShellOptions;
  readonly store: SdkGameStore;
  readonly fonts: GameFonts;
  readonly suspended: Map<string, SuspendedGame>;
}

const positiveInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

/** A game's notes as the sounder takes them; undefined when they are not whole positive Hz and ms. */
function checkedNotes(sound: unknown): { hz: number; ms: number }[] | undefined {
  const notes: unknown = (sound as { notes?: unknown } | null)?.notes;
  if (!Array.isArray(notes)) return undefined;
  const checked: { hz: number; ms: number }[] = [];
  for (const each of notes as readonly ({ hz?: unknown; ms?: unknown } | null)[]) {
    const hz = each?.hz;
    const ms = each?.ms;
    if (!positiveInteger(hz) || !positiveInteger(ms)) return undefined;
    checked.push({ hz, ms });
  }
  return checked;
}

class SdkSessionWidget implements Widget {
  readonly #state: ShellState;
  readonly #manifest: GameManifest;
  /** Undefined when the module could not start the session. */
  readonly #session: GameSession | undefined;
  /** The ms played: the session time is its whole part. */
  #elapsedMs: number;
  /** Continue: the board and the session time stand until a key. */
  #waiting: boolean;
  /** The game keys whose key-down the game got and whose release it has not. */
  readonly #held = new Set<GameKey>();
  /** Why the shell gave the session up, if it did (the session's own `failure` aside). */
  #broken: string | undefined;
  /** A ring interrupted the game: it leaves when the flow resumes. */
  #interrupted = false;
  /** The phone's events when the game opened (plan 21: a new one leaves it). */
  readonly #events: number;
  /** The kernel time of the last look at the session: no effect is stamped before it. */
  #settledAt: number;
  /** The widget has handed the screen on: suspended, quit, over or failed. */
  #done = false;
  /** The screen before the game's first frame. */
  readonly #before: Uint8Array;
  /** The frame last shown and its model (the flow repaints only a new model). */
  #shown: { readonly packed: Uint8Array; readonly model: GameFrameModel } | undefined;

  constructor(state: ShellState, module: GameModule, play: { readonly mode: string } | undefined) {
    const { options, store } = state;
    const manifest = module.manifest;
    this.#state = state;
    this.#manifest = manifest;
    this.#events = options.games.events?.() ?? 0;
    this.#settledAt = options.games.now();
    const before = options.screen?.();
    this.#before = before?.length === GAME_FRAME_BYTES ? before : BLANK_FRAME;
    const suspended = state.suspended.get(manifest.id);
    state.suspended.delete(manifest.id);
    if (play === undefined) {
      if (suspended === undefined) {
        throw new Error(`Continue without a suspended game of "${manifest.id}".`);
      }
      this.#session = suspended.session;
      this.#elapsedMs = suspended.elapsedMs;
      this.#waiting = true;
      return;
    }
    // New game discards the suspended one, as Snake II's does.
    suspended?.session.dispose();
    this.#elapsedMs = 0;
    this.#waiting = false;
    const start: GameStart = {
      mode: play.mode,
      level: store.level(manifest),
      choices: store.choices(manifest),
      seed: options.seed() >>> 0,
      topScore: store.topScore(manifest),
      storage: store.data(manifest),
    };
    try {
      this.#session = module.start(start, state.fonts);
    } catch (error) {
      this.#broken = `start: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  /** The session time: whole ms played since New game. */
  get #time(): number {
    return Math.min(Math.floor(this.#elapsedMs), MAX_SESSION_MS);
  }

  get keyboard() {
    return this.#manifest.keyboard;
  }

  render(): GameFrameModel {
    if (this.#done && this.#shown !== undefined) return this.#shown.model;
    const frame = this.#session?.frame();
    // A frame of another size is a broken session (`#settle` ends it): the last one stays.
    const packed =
      frame === undefined
        ? (this.#shown?.packed ?? this.#before)
        : frame.length === GAME_FRAME_BYTES
          ? frame
          : (this.#shown?.packed ?? this.#before);
    if (this.#shown?.packed !== packed) this.#shown = { packed, model: gameFrame(packed) };
    return this.#shown.model;
  }

  onKeyDown(key: PhoneKey, flow: Flow): void {
    if (this.#done) return;
    if (key === "navi" || key === "c") {
      this.#leave(flow);
      return;
    }
    // The power key is not a game key.
    if (!GAME_KEYS.has(key)) return;
    const name = key as GameKey;
    // Continue: this key resumes the game, delivered at the time the game was suspended at.
    this.#waiting = false;
    this.#held.add(name);
    this.#call((session) => session.keyDown(name, this.#time));
    this.#settle(flow);
  }

  onKey(key: PhoneKey, flow: Flow): void {
    // A release reaches the game only for a key whose key-down it got.
    if (this.#done || !this.#held.delete(key as GameKey)) return;
    this.#call((session) => session.keyUp(key as GameKey, this.#time));
    this.#settle(flow);
  }

  tick(dtMs: number, flow: Flow): void {
    if (this.#done) return;
    // Plan 22: a call interrupted the game (`interrupted`); plan 21: an alert fell due.
    if (this.#interrupted || (this.#state.options.games.events?.() ?? 0) !== this.#events) {
      this.#leave(flow);
      return;
    }
    if (!this.#waiting) {
      this.#elapsedMs += Math.min(dtMs, SESSION_STEP_MAX_MS);
      // A sleeping game costs this comparison; a due wake runs at its own time (the session's).
      const wake = this.#session?.wake() ?? null;
      if (wake !== null && wake <= this.#time) {
        this.#call((session) => session.advance(this.#time));
      }
    }
    this.#settle(flow);
  }

  /** Plan 22: a ring leaves the game as Navi or C does, once the call is off the screen. */
  interrupted(): void {
    this.#interrupted = true;
  }

  /** The widget left the flow some other way (C held, power-off, a path): the session ends. */
  close(): void {
    this.#end();
  }

  /** One call into the session; whatever it throws ends the game in `Game error`. */
  #call(body: (session: GameSession) => void): void {
    const session = this.#session;
    if (session === undefined || this.#broken !== undefined) return;
    try {
      body(session);
    } catch (error) {
      this.#broken = `session: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  /**
   * Plays what the session has done since the last look: its effects, each stamped with the
   * kernel time its session ms stands for (no earlier than the last look: a remote session's
   * arrive late and play then), then its end, if it ended or failed.
   */
  #settle(flow: Flow): void {
    const session = this.#session;
    if (session === undefined) {
      this.#fail(flow);
      return;
    }
    const { games } = this.#state.options;
    const now = games.now();
    let over: { readonly score: number | undefined } | undefined;
    let effects: readonly GameEffect[] = [];
    this.#call((each) => {
      effects = each.drain();
    });
    for (const effect of effects) {
      if (over !== undefined || this.#broken !== undefined) break;
      const at = Math.max(this.#settledAt, now - (this.#elapsedMs - effect.at));
      switch (effect.kind) {
        case "sound": {
          if (effect.sound === "eat" || effect.sound === "crash") {
            games.cues.cue({ kind: effect.sound }, at);
            break;
          }
          const notes = checkedNotes(effect.sound);
          if (notes === undefined) this.#broken = "effect: a sound that is not a sound";
          else games.cues.cue({ kind: "notes", notes }, at);
          break;
        }
        case "vibrate":
          if (!positiveInteger(effect.ms)) this.#broken = "effect: a vibration of no length";
          else games.cues.cue({ kind: "vibrate", ms: effect.ms }, at);
          break;
        case "save":
          if (
            !(effect.bytes instanceof Uint8Array) ||
            effect.bytes.length > (this.#manifest.storageBytes ?? 0)
          ) {
            this.#broken = "effect: a save over the game's quota";
          } else this.#state.store.setData(this.#manifest, effect.bytes);
          break;
        case "over": {
          const { score } = effect;
          const valid =
            score === undefined ||
            (Number.isSafeInteger(score) && score >= 0 && score <= MAX_SESSION_MS);
          if (valid) over = { score };
          else this.#broken = "effect: a score that is not a score";
          break;
        }
        default:
          this.#broken = "effect: of no known kind";
      }
    }
    this.#settledAt = now;
    const frame = session.frame();
    if (frame !== undefined && frame.length !== GAME_FRAME_BYTES) {
      this.#broken ??= "frame: not the LCD's size";
    }
    if (this.#broken !== undefined || session.failure !== undefined) this.#fail(flow);
    else if (over !== undefined) this.#over(flow, over.score);
  }

  /** Navi, C or an interruption: the game suspends to its menu, or quits if it does not suspend. */
  #leave(flow: Flow): void {
    // No key stays down in the game: each held one is released at the time it leaves at.
    for (const key of this.#held) this.#call((session) => session.keyUp(key, this.#time));
    this.#held.clear();
    this.#settle(flow);
    const session = this.#session;
    if (this.#done || session === undefined) return;
    if (!this.#manifest.suspend) {
      this.#end();
      flow.back();
      return;
    }
    this.render();
    this.#done = true;
    this.#stop();
    this.#state.suspended.set(this.#manifest.id, { session, elapsedMs: this.#elapsedMs });
    flow.back(1, { select: CONTINUE_SLUG, row: "top" });
  }

  /** The game's sound and vibration stop: a tune cannot outlive its game (D10). */
  #stop(): void {
    const { games } = this.#state.options;
    games.cues.cue({ kind: "stop" }, games.now());
  }

  /** The session is over: its last frame stays for the screen that follows, and it is disposed. */
  #end(): void {
    if (this.#done) return;
    this.render();
    this.#done = true;
    this.#session?.dispose();
    this.#stop();
  }

  /**
   * `over` (D5): the stock game-over screens with the score, a new top score written and cued
   * first; a game without scores, or an `over()` with none, goes straight back to its menu.
   */
  #over(flow: Flow, score: number | undefined): void {
    const { games } = this.#state.options;
    const { store } = this.#state;
    const manifest = this.#manifest;
    this.#end();
    const select = newGameSlug(manifest);
    if (manifest.scores === false || score === undefined) {
      flow.back(1, { select, row: "top" });
      return;
    }
    const topScore = score > store.topScore(manifest);
    if (topScore) {
      store.setTopScore(manifest, score);
      games.cues.cue({ kind: "top-score" }, games.now());
    }
    flow.replace(
      gameOver({
        ending: { kind: topScore ? "top-score" : "score", score: String(score) },
        select,
        games,
      }),
    );
  }

  /** A failed game (it threw, broke a limit or the protocol, or was stopped): `Game error`. */
  #fail(flow: Flow): void {
    this.#end();
    flow.replace(
      note({
        lines: GAME_ERROR_LINES,
        timeline: timelineById(GAME_ERROR_TIMELINE, "the game error note"),
        end: { select: newGameSlug(this.#manifest), row: "top" },
      }),
    );
  }
}

/** The shell of one phone: its games' stored values, their suspended sessions and their screens. */
export function createSdkShell(options: SdkShellOptions): StockSdkShell {
  const state: ShellState = {
    options,
    store: new SdkGameStore(options.eeprom),
    fonts: options.fonts ?? STOCK_GAME_FONTS,
    suspended: new Map(),
  };
  return {
    store: state.store,
    suspended: (id) => state.suspended.has(id),
    play: (module, mode) => new SdkSessionWidget(state, module, { mode }),
    resume: (module) => new SdkSessionWidget(state, module, undefined),
    powerOff() {
      for (const { session } of state.suspended.values()) session.dispose();
      state.suspended.clear();
    },
  };
}
