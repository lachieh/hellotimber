// The conformance fixtures (plan 28 D11): one small game written twice, as a user script and as a
// Wasm module, with the replay both must pass. A host of user games proves itself with them: the
// sandbox runs each through its worker and checks the same replay.

import { decodeBase64 } from "./base64";
import {
  CONFORMANCE_JS,
  CONFORMANCE_MANIFEST,
  CONFORMANCE_REPLAY,
  CONFORMANCE_WASM_BASE64,
} from "./generated/conformance";
import { GAME_PACKAGE_FORMAT } from "./package";

/**
 * `CONFORMANCE_JS`: a script whose value is the game's `GameFactory` (no imports).
 * `CONFORMANCE_MANIFEST`: the manifest both forms declare.
 * `CONFORMANCE_REPLAY`: `game-replay 1` text, recorded from the script through `localGame`.
 */
export { CONFORMANCE_JS, CONFORMANCE_MANIFEST, CONFORMANCE_REPLAY };

/** The same game as an ABI v1 module, for `wasmGame`. */
export const CONFORMANCE_WASM: Uint8Array = /* @__PURE__ */ decodeBase64(CONFORMANCE_WASM_BASE64);

/** Both forms as `nokia-game 1` packages, as a user would install them. */
export const CONFORMANCE_PACKAGES: { readonly js: unknown; readonly wasm: unknown } = {
  js: { format: GAME_PACKAGE_FORMAT, manifest: CONFORMANCE_MANIFEST, js: CONFORMANCE_JS },
  wasm: {
    format: GAME_PACKAGE_FORMAT,
    manifest: CONFORMANCE_MANIFEST,
    wasm: CONFORMANCE_WASM_BASE64,
  },
};
