// The host side of the protocol (plan 28 D6-D8, "Message protocol"): a `GameModule` whose sessions
// run in a worker. A session sends the host's calls as ordered messages and caches the newest
// frame, effects and wake that have arrived, so the host never waits for a game. Every message
// from the worker is untrusted input (D7 L5).

import type {
  GameEffect,
  GameFonts,
  GameKey,
  GameManifest,
  GameModule,
  GameSession,
  GameSound,
  GameStart,
} from "./contract";
import { GAME_DIGITS } from "./digits";
import {
  MAX_EFFECTS_PER_REPLY,
  MAX_NOTES_PER_REPLY,
  MAX_SESSION_MS,
  MAX_STORAGE_BYTES,
  MIN_WAKE_MS,
  PACKED_FRAME_BYTES,
  WATCHDOG_MS,
} from "./limits";
import { validateManifest } from "./manifest";
import { PROTOCOL_VERSION, type GamePort, type HostMessage } from "./protocol";
import { checkReplay, type GameReplay, type ReplayMismatch } from "./replay";

/** A worker for one session: where to talk to it and how to end it. */
export interface GameConnection {
  readonly port: GamePort;
  /** Ends the worker. Called once: on `dispose`, or as soon as the session fails. */
  terminate(): void;
}

export interface RemoteGameOptions {
  /** What the session's `load` message carries: the game, in whatever form the worker's loader reads. */
  readonly package?: unknown;
  /** How long the oldest unanswered message may wait while playing (default `WATCHDOG_MS.play`). */
  readonly watchdogMs?: number;
  /** The same for `load` (default `WATCHDOG_MS.load`). */
  readonly loadWatchdogMs?: number;
  /** Runs `callback` once after `ms` unless the function it returns is called first (default `setTimeout`). */
  readonly setTimer?: (callback: () => void, ms: number) => () => void;
}

export interface RemoteGameSession extends GameSession {
  /** Resolves once no message is unanswered, or the session has failed or been disposed. */
  settled(): Promise<void>;
  /** What the worker got wrong, for a developer, when `failure` is `protocol`. */
  readonly violation: string | undefined;
}

export interface RemoteGameModule extends GameModule {
  start(start: GameStart, fonts: GameFonts): RemoteGameSession;
}

const KEYS: readonly string[] = [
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
];
/** The failures a `localGame` session reports. */
const SESSION_FAILURE = /^(?:(?:game|wake|effect|limit): [\s\S]*|clock)$/;

/** A message the host sent and has no reply to yet. */
interface Sent {
  readonly seq: number;
  readonly type: "load" | "start" | "key" | "advance";
  /** The `now` of the message before it and its own: the reply's effects were made between them. */
  readonly from: number;
  readonly now: number;
  /** The most game calls the reply can carry. */
  readonly calls: number;
}

class Violation extends Error {}

function violation(problem: string): never {
  throw new Violation(problem);
}

/** An untrusted value, named for a developer without running anything of its own. */
function shown(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(value);
  return typeof value === "object" && value !== null ? "an object" : String(value);
}

function positiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function record(value: unknown, what: string): Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null) violation(`${what} is not an object`);
  return value as Record<string, unknown>;
}

function defaultTimer(callback: () => void, ms: number): () => void {
  const timer = setTimeout(callback, ms);
  return () => clearTimeout(timer);
}

function startSession(
  manifest: GameManifest,
  connection: GameConnection,
  start: GameStart,
  fonts: GameFonts,
  quota: number,
  options: RemoteGameOptions,
): RemoteGameSession {
  const { port } = connection;
  const setTimer = options.setTimer ?? defaultTimer;
  const flight: Sent[] = [];
  let seq = 0;
  /** The session ms of the host's last call, and of the last message sent. */
  let now = 0;
  let sentNow = 0;
  let wake: number | null = null;
  let advancing = false;
  let frame: Uint8Array | undefined;
  let effects: GameEffect[] = [];
  let failure: string | undefined;
  let broken: string | undefined;
  let over = false;
  let disposed = false;
  let connected = true;
  let cancelWatchdog: (() => void) | undefined;
  let waiting: (() => void)[] = [];

  const alive = (): boolean => !disposed && !over && failure === undefined;

  function release(): void {
    const resolvers = waiting;
    waiting = [];
    for (const resolve of resolvers) resolve();
  }

  /** The watchdog runs for the oldest unanswered message (D8). */
  function watch(): void {
    cancelWatchdog?.();
    cancelWatchdog = undefined;
    const oldest = flight[0];
    if (oldest === undefined) return;
    cancelWatchdog = setTimer(
      () => fail("watchdog"),
      oldest.type === "load"
        ? (options.loadWatchdogMs ?? WATCHDOG_MS.load)
        : (options.watchdogMs ?? WATCHDOG_MS.play),
    );
  }

  function disconnect(): void {
    if (!connected) return;
    connected = false;
    cancelWatchdog?.();
    cancelWatchdog = undefined;
    port.onmessage = null;
    connection.terminate();
    release();
  }

  function fail(reason: string): void {
    if (failure !== undefined || disposed) return;
    failure = reason;
    wake = null;
    disconnect();
  }

  function send(message: Record<string, unknown> & Pick<Sent, "type">, at: number): void {
    const elapsed = Math.ceil((at - sentNow) / MIN_WAKE_MS);
    flight.push({
      seq,
      type: message.type,
      from: sentNow,
      now: at,
      // Wakes are MIN_WAKE_MS apart at least, and the worker has run those due by the message
      // before. A key adds its own call, and a start is `create` and `update(0)`.
      calls: message.type === "start" ? 2 : message.type === "key" ? elapsed + 1 : elapsed,
    });
    sentNow = at;
    port.postMessage({ v: PROTOCOL_VERSION, seq: seq++, ...message } as HostMessage, []);
    if (flight.length === 1) watch();
  }

  function checkedSound(value: unknown, notes: { left: number }): GameSound {
    if (value === "eat" || value === "crash") return value;
    const list = record(value, "a sound").notes;
    if (!Array.isArray(list)) violation("a sound has no notes");
    notes.left -= list.length;
    if (notes.left < 0) violation("more notes than the reply's calls can make");
    return Object.freeze({
      notes: Object.freeze(
        list.map((note: unknown) => {
          const { hz, ms } = record(note, "a note");
          if (!positiveInteger(hz) || !positiveInteger(ms)) {
            violation("a note's hz and ms are not positive integers");
          }
          return Object.freeze({ hz, ms });
        }),
      ),
    });
  }

  /** The reply's effects as frozen plain data of our own, or a violation. */
  function checkedEffects(list: unknown, sent: Sent): GameEffect[] {
    if (!Array.isArray(list)) violation("effects is not a list");
    if (list.length > MAX_EFFECTS_PER_REPLY * sent.calls) {
      violation(
        `${list.length} effects; the reply's calls can make ${sent.calls} times ${MAX_EFFECTS_PER_REPLY}`,
      );
    }
    const notes = { left: MAX_NOTES_PER_REPLY * sent.calls };
    let at = sent.from;
    let ended = over;
    return list.map((value: unknown): GameEffect => {
      const effect = record(value, "an effect");
      const made = effect.at;
      if (typeof made !== "number" || !Number.isInteger(made) || made < at || made > sent.now) {
        violation(`an effect at ${shown(made)} ms, outside ${at}..${sent.now}`);
      }
      at = made;
      switch (effect.kind) {
        case "sound":
          return Object.freeze({ kind: "sound", at, sound: checkedSound(effect.sound, notes) });
        case "vibrate":
          if (!positiveInteger(effect.ms)) violation("a vibration is not a positive integer");
          return Object.freeze({ kind: "vibrate", at, ms: effect.ms });
        case "save": {
          const bytes = effect.bytes;
          if (!(bytes instanceof Uint8Array)) violation("saved bytes are not a Uint8Array");
          if (bytes.length > quota) violation(`${bytes.length} bytes saved; the quota is ${quota}`);
          return Object.freeze({ kind: "save", at, bytes: bytes.slice() });
        }
        case "over": {
          const score = effect.score;
          if (ended) violation("a second over");
          ended = true;
          if (
            score !== undefined &&
            !(
              typeof score === "number" &&
              Number.isInteger(score) &&
              score >= 0 &&
              score <= MAX_SESSION_MS
            )
          ) {
            violation(`a score of ${shown(score)}`);
          }
          return Object.freeze({ kind: "over", at, score });
        }
        default:
          return violation(`an effect of kind ${shown(effect.kind)}`);
      }
    });
  }

  /** Takes one message from the worker; throws a Violation unless it is the reply now due. */
  function receive(data: unknown): void {
    const reply = record(data, "the message");
    const sent = flight[0];
    if (reply.v !== PROTOCOL_VERSION) violation(`protocol version ${shown(reply.v)}`);
    if (sent === undefined) violation(`a reply to ${shown(reply.seq)}, which nothing waits for`);
    if (reply.seq !== sent.seq) {
      violation(`a reply to ${shown(reply.seq)} while ${sent.seq} is the oldest unanswered`);
    }

    if (sent.type === "load") {
      if (reply.type === "error" && typeof reply.message === "string") {
        // The game's own code did not load: its failure, not the worker's.
        return fail(`game: ${reply.message}`);
      }
      if (reply.type !== "loaded") violation(`${shown(reply.type)} in reply to load`);
      let loaded: GameManifest;
      try {
        loaded = validateManifest(reply.manifest);
      } catch (error) {
        violation(error instanceof Error ? error.message : String(error));
      }
      if (JSON.stringify(loaded) !== JSON.stringify(manifest)) {
        violation("the worker loaded a game with another manifest");
      }
      flight.shift();
      return;
    }

    if (reply.type === "error")
      violation(`the worker refused ${sent.type}: ${shown(reply.message)}`);
    if (reply.type !== "done") violation(`${shown(reply.type)} in reply to ${sent.type}`);
    const next = reply.wake;
    if (next !== null && !(typeof next === "number" && Number.isInteger(next) && next > sent.now)) {
      violation(`a wake at ${shown(next)}, not a whole ms after ${sent.now}`);
    }
    const failed = reply.failure;
    if (failed !== undefined) {
      if (typeof failed !== "string" || !SESSION_FAILURE.test(failed)) {
        violation("a failure no session reports");
      }
      if (next !== null) violation("a wake from a failed session");
    }
    const buffer = reply.frame;
    if (buffer !== undefined) {
      if (!(buffer instanceof ArrayBuffer)) violation("a frame that is not an ArrayBuffer");
      if (buffer.byteLength !== PACKED_FRAME_BYTES) {
        violation(`a frame of ${buffer.byteLength} bytes`);
      }
    }
    const made = checkedEffects(reply.effects, sent);
    if (
      over &&
      (next !== null || buffer !== undefined || made.length > 0 || failed !== undefined)
    ) {
      violation("a reply that is not empty after over");
    }

    flight.shift();
    if (sent.type === "advance") advancing = false;
    effects.push(...made);
    if (buffer !== undefined) frame = new Uint8Array(buffer);
    over ||= made.some((effect) => effect.kind === "over");
    wake = over ? null : next;
    if (failed !== undefined) fail(failed);
  }

  port.onmessage = (event: { readonly data: unknown }) => {
    if (!connected) return;
    try {
      receive(event?.data);
    } catch (error) {
      if (!(error instanceof Violation)) throw error;
      broken = error.message;
      fail("protocol");
      return;
    }
    if (!connected) return;
    watch();
    if (flight.length === 0) release();
  };

  /** Whether the session takes a call at `nowMs`; a host that goes back in time has a bug. */
  function enter(nowMs: number): boolean {
    if (!alive()) return false;
    if (!Number.isInteger(nowMs) || nowMs < now) {
      throw new RangeError(
        `Session time is whole ms that never decrease: got ${nowMs} after ${now}`,
      );
    }
    now = nowMs;
    return true;
  }

  function key(name: GameKey, nowMs: number, down: boolean): void {
    if (!KEYS.includes(name)) throw new TypeError(`${JSON.stringify(name)} is not a game key`);
    if (enter(nowMs)) send({ type: "key", now: nowMs, down, key: name }, nowMs);
  }

  /** The cached wake, unless a message already sent will run it. */
  const pending = (): number | null =>
    !alive() || advancing || wake === null || wake <= sentNow ? null : wake;

  send({ type: "load", package: options.package }, 0);
  send({ type: "start", start, fonts }, 0);

  return {
    keyDown: (name, nowMs) => key(name, nowMs, true),
    keyUp: (name, nowMs) => key(name, nowMs, false),
    advance(nowMs) {
      if (!enter(nowMs)) return;
      const due = pending();
      // The session's clock runs out even while the game sleeps: the worker's session says so.
      const ends = nowMs >= MAX_SESSION_MS && sentNow < MAX_SESSION_MS && !advancing;
      if ((due === null || due > nowMs) && !ends) return;
      advancing = true;
      send({ type: "advance", now: nowMs }, nowMs);
    },
    wake: pending,
    frame: () => frame,
    drain() {
      const drained = effects;
      effects = [];
      return drained;
    },
    get failure() {
      return failure;
    },
    get violation() {
      return broken;
    },
    settled() {
      if (!connected || flight.length === 0) return Promise.resolve();
      return new Promise((resolve) => waiting.push(resolve));
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (connected) port.postMessage({ v: PROTOCOL_VERSION, seq: seq++, type: "dispose" }, []);
      disconnect();
    },
  };
}

/**
 * A game that runs in a worker. `connect` gives each session a worker of its own, whose other end
 * runs `serveGame`; the session loads `options.package` there and starts at once, without waiting.
 * Its results lag by the round trip: `frame()`, `drain()` and `wake()` give what has arrived. The
 * game itself is called at exactly the times `localGame` would call it.
 *
 * Beyond a local session's failures, `failure` is `watchdog` (the oldest unanswered message waited
 * too long) or `protocol` (the worker sent something the protocol does not allow). A reply is held
 * to D19's bounds for each game call it can carry, so a host that fell behind fails no game.
 */
export function remoteGameModule(
  manifest: GameManifest,
  connect: () => GameConnection,
  options: RemoteGameOptions = {},
): RemoteGameModule {
  const checked = validateManifest(manifest);
  const quota = Math.min(checked.storageBytes ?? 0, MAX_STORAGE_BYTES);
  return Object.freeze({
    manifest: checked,
    start(start: GameStart, fonts: GameFonts) {
      if (start.storage.length > quota) {
        throw new RangeError(
          `start.storage holds ${start.storage.length} bytes; ${checked.id} may keep ${quota}`,
        );
      }
      return startSession(checked, connect(), start, fonts, quota, options);
    },
  });
}

/**
 * `checkReplay` for a remote module. It plays the replay call by call, waiting for each reply, so
 * that every frame is seen with the ms it was drawn at, and then compares what arrived exactly as
 * `checkReplay` does. The worker must answer by itself: use a real timer for the watchdog.
 */
export async function checkRemoteReplay(
  module: RemoteGameModule,
  replay: GameReplay,
  options: { readonly fonts?: GameFonts } = {},
): Promise<ReplayMismatch | undefined> {
  const fonts = options.fonts ?? { game: GAME_DIGITS };
  /** What the session showed after each call, the start first. */
  const tape: {
    readonly wake: number | null;
    readonly frame: Uint8Array | undefined;
    readonly effects: readonly GameEffect[];
    readonly failure: string | undefined;
  }[] = [];
  const session = module.start(replay.start, fonts);
  let over = false;
  const settle = async (): Promise<void> => {
    await session.settled();
    const effects = session.drain();
    over ||= effects.some((effect) => effect.kind === "over");
    tape.push({ wake: session.wake(), frame: session.frame(), effects, failure: session.failure });
  };
  try {
    await settle();
    // The calls `checkReplay` makes: each wake at its own time, each key, then the end.
    for (let next = 0; !over && session.failure === undefined; ) {
      const wake = session.wake() ?? Number.POSITIVE_INFINITY;
      const key = replay.input[next];
      const at = Math.min(wake, key?.at ?? Number.POSITIVE_INFINITY, replay.until);
      if (wake === at) session.advance(at);
      else if (key?.at === at) {
        if (key.down) session.keyDown(key.key, at);
        else session.keyUp(key.key, at);
        next++;
      } else {
        session.advance(replay.until);
        await settle();
        break;
      }
      await settle();
    }
  } finally {
    session.dispose();
  }

  // The same calls again, answered at once from the tape.
  const taped: GameModule = {
    manifest: module.manifest,
    start() {
      let step = 0;
      let drained = -1;
      const call = (): void => {
        if (step < tape.length - 1) step++;
      };
      return {
        keyDown: call,
        keyUp: call,
        advance: call,
        wake: () => tape[step]!.wake,
        frame: () => tape[step]!.frame,
        drain() {
          if (drained === step) return [];
          drained = step;
          return tape[step]!.effects;
        },
        get failure() {
          return tape[step]!.failure;
        },
        dispose() {},
      };
    },
  };
  return checkReplay(taped, replay, { fonts });
}
