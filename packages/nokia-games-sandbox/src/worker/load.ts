// The worker's loader (plan 28 D14): a `load` message's package becomes a game definition. It
// knows no realm: the caller says how a script is evaluated and which SDK object the game gets.

import {
  GAME_PACKAGE_FORMAT,
  parseGamePackage,
  validateManifest,
  wasmGame,
  type GameContext,
  type GameDefinition,
  type GamePackage,
  type GameSdk,
} from "@heywood.dev/nokia-games-sdk";

function invalid(problem: string): never {
  throw new Error(`Invalid game package: ${problem}`);
}

/**
 * The package as the host sends it. A host that has parsed the package sends the Wasm module as
 * bytes, `{ format, manifest, wasm: Uint8Array }`, so a large module is neither encoded for the
 * trip nor decoded here. Anything else is a `nokia-game 1` package as data or as JSON text.
 */
function readPackage(pkg: unknown): GamePackage {
  if (typeof pkg !== "object" || pkg === null) return parseGamePackage(pkg);
  const { format, manifest, wasm, ...others } = pkg as Record<string, unknown>;
  if (!(wasm instanceof Uint8Array)) return parseGamePackage(pkg);
  if (format !== GAME_PACKAGE_FORMAT) invalid(`format: expected "${GAME_PACKAGE_FORMAT}"`);
  const extra = Object.keys(others)[0];
  if (extra !== undefined) {
    invalid(extra === "js" ? "expected exactly one of js and wasm" : `${extra}: no such field`);
  }
  return { format, manifest: validateManifest(manifest), wasm };
}

export interface GameRealm {
  /** The completion value of a script, evaluated where it can reach nothing of the host's. */
  evaluate(source: string): unknown;
  /** What a game factory receives. */
  readonly sdk: GameSdk;
}

/**
 * Loads a package: a Wasm module through `wasmGame`, whose import object is the ABI's and nothing
 * else; a script by evaluating it in `realm`, calling the factory it gives with the SDK and
 * requiring the manifest the code declares to equal the package's, so the menu the host built is
 * the game's own. Throws when the package or the game is not valid.
 */
export function loadGame(pkg: unknown, realm: GameRealm): GameDefinition {
  const parsed = readPackage(pkg);
  if (parsed.wasm !== undefined) return wasmGame(parsed.manifest, parsed.wasm);

  const factory = realm.evaluate(parsed.js);
  if (typeof factory !== "function") throw new Error("The script's value is not a function");
  const definition: unknown = factory(realm.sdk);
  if (typeof definition !== "object" || definition === null) {
    throw new Error("The factory did not return a game definition");
  }
  const game = definition as Partial<GameDefinition>;
  const declared = validateManifest(game.manifest);
  if (JSON.stringify(declared) !== JSON.stringify(parsed.manifest)) {
    throw new Error("The game's manifest is not the package's");
  }
  if (typeof game.create !== "function") throw new Error("The game definition has no create");
  // The manifest is the package's own copy: nothing the game does later changes it.
  return { manifest: parsed.manifest, create: (ctx: GameContext) => game.create!(ctx) };
}
