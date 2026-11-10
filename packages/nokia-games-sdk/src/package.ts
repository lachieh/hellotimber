// User game packages (plan 28 D14): `nokia-game 1` JSON, holding a manifest and either the game's
// script or its Wasm module. A package reaches the host as untrusted data.

import { decodeBase64 } from "./base64";
import type { GameManifest } from "./contract";
import { MAX_PACKAGE_BYTES } from "./limits";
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

/** The length of `text` as UTF-8, counted here because an SES compartment has no TextEncoder. */
function utf8Bytes(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit < 0x80) bytes += 1;
    else if (unit < 0x800) bytes += 2;
    else if (unit >= 0xd800 && unit < 0xdc00 && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

function checkSize(text: string): void {
  const bytes = utf8Bytes(text);
  if (bytes > MAX_PACKAGE_BYTES) {
    fail(`${bytes} bytes; a package holds at most ${MAX_PACKAGE_BYTES}`);
  }
}

/**
 * Checks a `nokia-game 1` package and returns a frozen copy with its Wasm bytes decoded. `value`
 * is the package as data, or its JSON text. Throws `Invalid game package: …`, or
 * `validateManifest`'s error for the manifest. A package's size (D19) is that of its JSON text:
 * the text given, or the compact JSON of the data.
 */
export function parseGamePackage(value: unknown): GamePackage {
  let data: unknown = value;
  if (typeof value === "string") {
    checkSize(value);
    try {
      data = JSON.parse(value);
    } catch {
      fail("expected JSON text");
    }
  } else {
    let json: string | undefined;
    try {
      json = JSON.stringify(value);
    } catch {
      fail("expected JSON data");
    }
    if (json !== undefined) checkSize(json);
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
