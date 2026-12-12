import {
  GAME_DIGITS,
  GAME_PACKAGE_FORMAT,
  PACKED_FRAME_BYTES,
  encodeBase64,
  remoteGameModule,
  type GameManifest,
  type GameStart,
  type RemoteGameOptions,
  type RemoteGameSession,
} from "@heywood.dev/nokia-games-sdk";
import { GAME_WORKER_SOURCE } from "../../src/worker-source";
import { connectNodeWorker } from "./node-worker";

/** The smallest manifest: one play item, and room to save what a probe saw. */
export const HOSTILE_MANIFEST: GameManifest = {
  sdk: 1,
  id: "hostile",
  name: "Hostile",
  splash: {
    frames: [encodeBase64(new Uint8Array(PACKED_FRAME_BYTES))],
    steps: [{ frame: 0, ms: 100 }],
  },
  menu: [{ kind: "play", slug: "new-game", label: "New game" }],
  scores: false,
  storageBytes: 1024,
};

export const START: GameStart = {
  mode: "",
  level: 1,
  choices: {},
  seed: 1,
  topScore: 0,
  storage: new Uint8Array(0),
};

/**
 * A `nokia-game 1` package whose script is a factory with `body` as its statements. In scope:
 * `sdk`, `manifest` (the package's own) and `say(ctx, text)`, which saves `text` for the test.
 */
export function scriptPackage(body: string): unknown {
  return {
    format: GAME_PACKAGE_FORMAT,
    manifest: HOSTILE_MANIFEST,
    js: `(function (sdk) {
  const manifest = ${JSON.stringify(HOSTILE_MANIFEST)};
  function say(ctx, text) {
    ctx.save(Uint8Array.from(String(text).slice(0, 1024), (character) => character.charCodeAt(0)));
  }
  ${body}
})`,
  };
}

/** A game whose instance is the object literal `instance`, with `ctx` in scope. */
export function gamePackage(instance: string): unknown {
  return scriptPackage(`return { manifest, create(ctx) { return ${instance}; } };`);
}

/**
 * A game whose first update runs `attempt` (the statements of a function) and reports
 * `value: <what it returned>` or `threw: <the error's name>`.
 */
export function probePackage(attempt: string): unknown {
  return gamePackage(`{
    update() {
      let seen;
      try {
        seen = "value: " + String((function () { ${attempt} })());
      } catch (error) {
        seen = "threw: " + (error && error.name);
      }
      say(ctx, seen);
      return null;
    },
    draw() {},
  }`);
}

/** A session of `pkg` in a new worker thread running the sandbox's worker script. */
export function startInWorker(
  pkg: unknown,
  options: Omit<RemoteGameOptions, "package"> = {},
): { readonly session: RemoteGameSession; readonly exited: Promise<void> } {
  let exited!: Promise<void>;
  const module = remoteGameModule(
    HOSTILE_MANIFEST,
    () => {
      const connection = connectNodeWorker(GAME_WORKER_SOURCE);
      exited = connection.exited;
      return connection;
    },
    { ...options, package: pkg },
  );
  return { session: module.start(START, { game: GAME_DIGITS }), exited };
}

/** What a session has said since the last call: its `say` texts, in order. */
export function said(session: RemoteGameSession): string[] {
  return session
    .drain()
    .flatMap((effect) => (effect.kind === "save" ? [String.fromCharCode(...effect.bytes)] : []));
}

/** What the package's first update said, or `failure: …` when the session died instead. */
export async function observe(pkg: unknown): Promise<string> {
  const { session } = startInWorker(pkg);
  try {
    await session.settled();
    return session.failure === undefined ? said(session).join("\n") : `failure: ${session.failure}`;
  } finally {
    session.dispose();
  }
}
