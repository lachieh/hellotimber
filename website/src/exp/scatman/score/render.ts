// What the stem renderer (scripts/scatman/render.ts) and the player agree on.
//
// Runs under Node's type stripping too: no imports.

/** `band.mp3` starts with this much silence, never played, holding one full-scale click. */
export const PRE_ROLL_S = 0.25;
/** Where the click sits in the pre-roll. An MP3 decoder may add its own delay to the front of the
 *  audio; the player finds the click and so knows where the band's time 0 landed. */
export const SYNC_CLICK_S = 0.125;

/** The tracks the stage draws from: a mouth's opening, and how loud a performer is. */
export const TRACK_CHANNELS: readonly string[] = ["jaw", "lipAp", "lipProt", "level"];

/**
 * A fingerprint of the plan the stems were rendered from (FNV-1a, 64 bits as hex): the test that
 * compares it with the score's tells stale audio from fresh.
 */
export function planHash(plan: string): string {
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < plan.length; i++) {
    hash ^= BigInt(plan.charCodeAt(i));
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, "0");
}
