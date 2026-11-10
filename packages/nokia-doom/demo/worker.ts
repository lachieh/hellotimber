// The playtest page's worker: the built package under the SDK's `localGame`, on this worker's
// clock. It is a way to play the module before the phone's shell and sandbox host it (plan 34
// Task 6); it is not the sandbox, and it trusts the package.
import {
  GAME_DIGITS,
  localGame,
  parseGamePackage,
  wasmGame,
  type GameEffect,
  type GameKey,
  type GameModule,
  type GameSession,
} from "@hellotimber/nokia-games-sdk";

export type ToWorker =
  | { readonly type: "load"; readonly package: unknown }
  | { readonly type: "start"; readonly level: number; readonly map: number; readonly seed: number }
  | { readonly type: "key"; readonly down: boolean; readonly key: GameKey }
  | { readonly type: "pause"; readonly paused: boolean };

export type FromWorker =
  | { readonly type: "loaded"; readonly ms: number }
  | { readonly type: "frame"; readonly frame: Uint8Array }
  | { readonly type: "effects"; readonly effects: readonly GameEffect[] }
  | { readonly type: "failure"; readonly message: string };

const post = (message: FromWorker) => postMessage(message);

let game: GameModule | undefined;
let session: GameSession | undefined;
/** Session time is the worker's clock less `origin`; while paused it stands at `pausedAt`. */
let origin = 0;
let pausedAt: number | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let shown: Uint8Array | undefined;

const now = () => pausedAt ?? Math.floor(performance.now() - origin);

function report(): void {
  if (!session) return;
  const frame = session.frame();
  if (frame && !(shown && frame.every((byte, i) => byte === shown![i]))) {
    shown = frame.slice();
    post({ type: "frame", frame: shown });
  }
  const effects = session.drain();
  if (effects.length > 0) post({ type: "effects", effects });
  if (session.failure !== undefined) {
    post({ type: "failure", message: session.failure });
    session = undefined;
  }
}

function schedule(): void {
  clearTimeout(timer);
  if (!session || pausedAt !== undefined) return;
  const wake = session.wake();
  if (wake === null) return;
  timer = setTimeout(
    () => {
      session?.advance(now());
      report();
      schedule();
    },
    Math.max(0, wake - now()),
  );
}

onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  try {
    if (message.type === "load") {
      const before = performance.now();
      const parsed = parseGamePackage(message.package);
      if (parsed.wasm === undefined) throw new Error("not a Wasm package");
      game = localGame(wasmGame(parsed.manifest, parsed.wasm));
      post({ type: "loaded", ms: Math.round(performance.now() - before) });
    } else if (message.type === "start") {
      if (!game) return;
      clearTimeout(timer);
      session?.dispose();
      origin = performance.now();
      pausedAt = undefined;
      shown = undefined;
      session = game.start(
        {
          mode: "",
          level: message.level,
          choices: { map: message.map },
          seed: message.seed,
          topScore: 0,
          storage: new Uint8Array(0),
        },
        { game: GAME_DIGITS },
      );
      report();
      schedule();
    } else if (message.type === "key") {
      if (!session || pausedAt !== undefined) return;
      if (message.down) session.keyDown(message.key, now());
      else session.keyUp(message.key, now());
      report();
      schedule();
    } else if (pausedAt === undefined && message.paused) {
      pausedAt = now();
      clearTimeout(timer);
    } else if (pausedAt !== undefined && !message.paused) {
      origin = performance.now() - pausedAt;
      pausedAt = undefined;
      schedule();
    }
  } catch (error) {
    post({ type: "failure", message: error instanceof Error ? error.message : String(error) });
  }
};
