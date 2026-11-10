// Plays one session of a game module to the end of its keys, reporting each new frame. The tests
// and `frames.ts` drive Doom through this, so both see the frames a host would.
import type { GameFonts, GameKey, GameModule, GameStart } from "@hellotimber/nokia-games-sdk";

export interface SessionKey {
  readonly at: number;
  readonly key: GameKey;
  readonly down: boolean;
}

export interface SessionFrame {
  /** The session ms of the call that drew it. */
  readonly at: number;
  readonly frame: Uint8Array;
}

const KEY_TOKEN = /^(0|[1-9][0-9]*):(up|down|[0-9*#])([+-]?)$/;

/**
 * Reads a replay's key syntax: `400:6` taps 6 at 400 ms, `2600:8+` holds 8 and `2750:8-` lets it
 * go. Times never decrease.
 */
export function parseKeys(text: string): SessionKey[] {
  const keys: SessionKey[] = [];
  for (const token of text.split(/\s+/).filter(Boolean)) {
    const match = KEY_TOKEN.exec(token);
    if (!match) throw new Error(`${JSON.stringify(token)} is not a key such as 400:6 or 2600:8+`);
    const at = Number(match[1]);
    if (keys.length > 0 && at < keys.at(-1)!.at) {
      throw new Error(`${token} is earlier than the key before it`);
    }
    const key = match[2] as GameKey;
    if (match[3] !== "-") keys.push({ at, key, down: true });
    if (match[3] !== "+") keys.push({ at, key, down: false });
  }
  return keys;
}

export const DEFAULT_START: GameStart = {
  mode: "",
  level: 3,
  choices: {},
  seed: 1,
  topScore: 0,
  storage: new Uint8Array(0),
};

/**
 * Runs `module` from `start` until `until` ms or its `over`, pressing `keys` on the way, and
 * returns every frame that differs from the one before. Throws when the session fails.
 */
export function playSession(
  module: GameModule,
  start: GameStart,
  keys: readonly SessionKey[],
  until: number,
  fonts: GameFonts,
): SessionFrame[] {
  const session = module.start(start, fonts);
  const frames: SessionFrame[] = [];
  let last: Uint8Array | undefined;
  let next = 0;
  let ended = false;

  const collect = (at: number): void => {
    if (session.failure !== undefined) {
      throw new Error(`${module.manifest.id} failed at ${at} ms: ${session.failure}`);
    }
    const frame = session.frame();
    if (frame !== undefined && frame !== last) frames.push({ at, frame: (last = frame) });
    if (session.drain().some((effect) => effect.kind === "over")) ended = true;
  };

  try {
    collect(0);
    while (!ended) {
      const key = keys[next];
      const wake = session.wake();
      const at = Math.min(key?.at ?? Infinity, wake ?? Infinity);
      if (at > until) break;
      if (key !== undefined && key.at === at) {
        next++;
        if (key.down) session.keyDown(key.key, at);
        else session.keyUp(key.key, at);
      } else {
        session.advance(at);
      }
      collect(at);
    }
  } finally {
    session.dispose();
  }
  return frames;
}
