// The game worker's runtime (plan 28 D7, layers L1 and L2). `scripts/bundle-worker.ts` bundles
// this file, the SDK included, into `src/generated/worker-runtime.ts`; the worker runs it after
// the SES shim, which defines `lockdown`, `harden` and `Compartment` as globals.

import { GameScreen, sdk, serveGame, type GamePort } from "@hellotimber/nokia-games-sdk";
import type {} from "ses";
import { loadGame } from "./load";

/**
 * Locks the worker's realm down and serves one game session over `port`. A script package is
 * evaluated in a compartment of its own with no globals but the language's, and its factory gets
 * a hardened SDK; a Wasm package gets the ABI's imports. Call it once per worker.
 *
 * Lockdown freezes the language's own objects, which the game shares with this realm. The SDK
 * object and the screen class are the only other shared objects a game can reach, so they are
 * hardened too: a game can change nothing that the code serving it relies on.
 */
export function startGameWorker(port: GamePort): void {
  lockdown();
  const hardened = harden(sdk);
  harden(GameScreen);
  serveGame(port, (pkg) =>
    loadGame(pkg, {
      evaluate: (source) => new Compartment({ globals: {}, __options__: true }).evaluate(source),
      sdk: hardened,
    }),
  );
}
