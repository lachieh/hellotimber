// Doom as a game package (plan 34). A host receives `dist/doom.nokia-game.json` as data and never
// imports this module: it is for the build script and the tests.
import type { GameManifest } from "@hellotimber/nokia-games-sdk";

/** One blank packed frame (504 zero bytes) in base64. Task 4 makes the splash from the title. */
const BLANK_FRAME = "A".repeat(672);

/** Doom's five skills are the game menu's Level; a session starts E1M1 at that skill. */
export const DOOM_MANIFEST: GameManifest = {
  sdk: 1,
  id: "doom",
  name: "DOOM",
  splash: { frames: [BLANK_FRAME], steps: [{ frame: 0, ms: 1000 }] },
  menu: [{ kind: "play", slug: "new-game", label: "New game" }, { kind: "level" }],
  level: { max: 5, initial: 3 },
  suspend: true,
  storageBytes: 0,
};

/** The built module. Absent until `vp run @hellotimber/nokia-doom#build` has run. */
export const DOOM_WASM_URL = new URL("../dist/doom.wasm", import.meta.url);
/** The built `nokia-game 1` package: the manifest and the module. */
export const DOOM_PACKAGE_URL = new URL("../dist/doom.nokia-game.json", import.meta.url);
