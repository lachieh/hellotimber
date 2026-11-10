// User game packages (plan 28 D14): `nokia-game 1` JSON, holding a manifest and either the game's
// script or its Wasm module. A package reaches the host as untrusted data.

import { decodeBase64 } from "./base64";
import type { GameManifest } from "./contract";
import { validateManifest } from "./manifest";

export const GAME_PACKAGE_FORMAT = "nokia-game 1";

interface PackageHead {
  readonly format: typeof GAME_PACKAGE_FORMAT;
  readonly manifest: GameManifest;
}
/** `js`: a script whose completion value is a `GameFactory`. `wasm`: an ABI v1 module's bytes. */
export type GamePackage =
  | (PackageHead & { readonly js: string; readonly wasm?: undefined })
  | (PackageHead & { readonly wasm: Uint8Array; readonly js?: undefined });

const FIELDS: readonly string[] = ["format", "manifest", "js", "wasm"];

function fail(problem: string): never {
  throw new Error(`Invalid game package: ${problem}`);
}

/**
 * Checks a `nokia-game 1` package and returns a frozen copy with its Wasm bytes decoded. `value`
 * is the package as data, or its JSON text. Throws `Invalid game package: …`, or
 * `validateManifest`'s error for the manifest. A package has no size limit.
 */
export function parseGamePackage(value: unknown): GamePackage {
  let data: unknown = value;
  if (typeof value === "string") {
    try {
      data = JSON.parse(value);
    } catch {
      fail("expected JSON text");
    }
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) fail("expected an object");

  const source = data as Record<string, unknown>;
  for (const key of Object.keys(source)) {
    if (!FIELDS.includes(key)) fail(`${key}: expected no such field`);
  }
  const { format, js, wasm } = source;
  if (format !== GAME_PACKAGE_FORMAT) fail(`format: expected "${GAME_PACKAGE_FORMAT}"`);
  if ((js === undefined) === (wasm === undefined)) fail("expected exactly one of js and wasm");
  const manifest = validateManifest(source.manifest);

  if (js !== undefined) {
    if (typeof js !== "string" || js === "") fail("js: expected the text of a script");
    return Object.freeze({ format, manifest, js });
  }
  let bytes: Uint8Array | undefined;
  try {
    if (typeof wasm === "string" && wasm !== "") bytes = decodeBase64(wasm);
  } catch {
    // not base64
  }
  if (bytes === undefined) fail("wasm: expected the base64 of a module");
  return Object.freeze({ format, manifest, wasm: bytes });
}
