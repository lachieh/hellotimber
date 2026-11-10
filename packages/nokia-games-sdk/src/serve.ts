// The worker side of the protocol (plan 28 D6, "Message protocol"): one `localGame` session behind
// a port. The session owns the game's schedule, so each message first runs the wakes due by its
// `now`, exactly as in-process, however late it arrives.

import type { GameDefinition, GameModule, GameSession } from "./contract";
import { localGame } from "./local";
import { PROTOCOL_VERSION, type GamePort, type HostMessage, type WorkerMessage } from "./protocol";

/**
 * Serves one game session over `port`. `load` turns the package of a `load` message into a
 * definition, and throws if it cannot; nothing here knows what a package is, or which realm runs
 * it. Every message but `dispose` gets one reply.
 */
export function serveGame(port: GamePort, load: (pkg: unknown) => GameDefinition): void {
  let module: GameModule | undefined;
  let session: GameSession | undefined;
  /** The frame the host has. */
  let sent: Uint8Array | undefined;

  function done(seq: number, played: GameSession): void {
    const reply = {
      v: PROTOCOL_VERSION,
      seq,
      type: "done",
      wake: played.wake(),
      effects: played.drain(),
      ...(played.failure !== undefined && { failure: played.failure }),
    } satisfies WorkerMessage;
    // The session makes a new frame only when the pixels change.
    const frame = played.frame();
    if (frame === undefined || frame === sent) {
      port.postMessage(reply, []);
      return;
    }
    sent = frame;
    const buffer = frame.slice().buffer as ArrayBuffer;
    port.postMessage({ ...reply, frame: buffer } satisfies WorkerMessage, [buffer]);
  }

  function handle(message: HostMessage): void {
    if (message.v !== PROTOCOL_VERSION) throw new Error("This worker speaks protocol 1");
    switch (message.type) {
      case "load": {
        if (module) throw new Error("A game is already loaded");
        module = localGame(load(message.package));
        const loaded = { v: PROTOCOL_VERSION, seq: message.seq, type: "loaded" } as const;
        port.postMessage({ ...loaded, manifest: module.manifest } satisfies WorkerMessage, []);
        return;
      }
      case "start":
        if (!module) throw new Error("No game is loaded");
        if (session) throw new Error("A worker serves one session");
        session = module.start(message.start, message.fonts);
        return done(message.seq, session);
      case "key":
        if (!session) throw new Error("No session has started");
        if (message.down) session.keyDown(message.key, message.now);
        else session.keyUp(message.key, message.now);
        return done(message.seq, session);
      case "advance":
        if (!session) throw new Error("No session has started");
        session.advance(message.now);
        return done(message.seq, session);
      case "dispose":
        session?.dispose();
        port.onmessage = null;
        return;
      default:
        throw new Error("Unknown message");
    }
  }

  port.onmessage = (event: { readonly data: HostMessage }) => {
    const message = event.data;
    try {
      handle(message);
    } catch (error) {
      const refusal = {
        v: PROTOCOL_VERSION,
        seq: message?.seq,
        type: "error",
        message: error instanceof Error ? error.message : String(error),
      } satisfies WorkerMessage;
      port.postMessage(refusal, []);
    }
  };
}
