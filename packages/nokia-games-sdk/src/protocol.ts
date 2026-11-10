// The messages between a host and the worker that runs a game (plan 28 D8, "Message protocol").
// The host messages the worker only for a key and for a wake that fell due; there is no tick.

import type { GameEffect, GameFonts, GameKey, GameManifest, GameStart } from "./contract";

export const PROTOCOL_VERSION = 1;

/**
 * What both ends talk through: a `MessagePort`, a `Worker`, a worker's global scope, or an adapter
 * over anything else that delivers messages in order. Setting `onmessage` starts delivery.
 */
export interface GamePort {
  /** `transfer`: the buffers that move with the message; none is an empty list. */
  postMessage(message: unknown, transfer: ArrayBuffer[]): void;
  // The event is whatever the port's own type declares; only its `data` is read.
  // oxlint-disable-next-line typescript/no-explicit-any
  onmessage: ((event: any) => void) | null;
}

interface Envelope {
  readonly v: typeof PROTOCOL_VERSION;
  /** Counts the host's messages from 0; a reply carries the `seq` of its message. */
  readonly seq: number;
}

/** `now`: the session ms, never decreasing from one message to the next. */
export type HostMessage =
  | (Envelope & { readonly type: "load"; readonly package: unknown })
  | (Envelope & { readonly type: "start"; readonly start: GameStart; readonly fonts: GameFonts })
  | (Envelope & {
      readonly type: "key";
      readonly now: number;
      readonly down: boolean;
      readonly key: GameKey;
    })
  | (Envelope & { readonly type: "advance"; readonly now: number })
  /** No reply. */
  | (Envelope & { readonly type: "dispose" });

export type WorkerMessage =
  /** The reply to `load`. */
  | (Envelope & { readonly type: "loaded"; readonly manifest: GameManifest })
  /** The package did not load, or the worker could not take the message. */
  | (Envelope & { readonly type: "error"; readonly message: string })
  /** The reply to `start`, `key` and `advance`: what the game did by the message's `now`. */
  | (Envelope & {
      readonly type: "done";
      /** The session ms of the next wake, after the message's `now`; null while the game sleeps. */
      readonly wake: number | null;
      /** The packed frame (504 bytes, transferred), only when it differs from the last one sent. */
      readonly frame?: ArrayBuffer;
      readonly effects: readonly GameEffect[];
      /** The session's `failure`, once it has one; the effects and frame before it still count. */
      readonly failure?: string;
    });
