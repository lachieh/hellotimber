// Doom as a game package (plan 34). A host receives `dist/doom.nokia-game.json` as data and never
// imports this module: it is for the build script and the tests.
import type { GameManifest, GameSplash } from "@hellotimber/nokia-games-sdk";
import { SPLASH_FRAMES } from "./splash.generated.ts";

/** The episode's maps in the order of the Map list: option `n` starts E1M`n + 1`. */
export const DOOM_MAPS: readonly string[] = Array.from({ length: 9 }, (_, i) => `E1M${i + 1}`);

/**
 * The keys (plan 34 D8), as the Instructions pages. Each page is plain words that wrap, in the
 * thin face's 84 pixels, into the three lines a stock text page holds, so it is one screen.
 */
export const DOOM_INSTRUCTIONS: readonly string[] = [
  "Walk with 2 and 8. Turn with 4 and 6.",
  "Sidestep with 1, 3. Fire with 5.",
  "Open doors and use switches with 0.",
  "Change weapon with # or the scroll keys.",
  "* shows the map. Level sets the skill: 5 is Nightmare.",
  "Your score is the monsters you kill.",
];

/** How long the title picture shows: a stock splash runs 2.5 to 3.5 s, and any key skips it. */
const SPLASH_MS = 3000;

/** The splash over `frames`: the engine's title picture, converted to the LCD by the build. */
export function doomSplash(frames: readonly string[]): GameSplash {
  return { frames, steps: frames.map((_, frame) => ({ frame, ms: SPLASH_MS })) };
}

/**
 * The game menu is the shell's (D7): Doom's five skills are the Level, the map is a choice, and
 * Navi and C suspend the game. Nothing is saved: every start is a pistol start.
 */
export const DOOM_MANIFEST: GameManifest = {
  sdk: 1,
  keyboard: {
    key: {
      ArrowUp: "2",
      ArrowDown: "8",
      ArrowLeft: "4",
      ArrowRight: "6",
      Control: "5",
      " ": "0",
      Escape: "c",
      Backspace: "c",
      Enter: "navi",
      Tab: "*",
      PageUp: "up",
      PageDown: "down",
    },
    code: { Comma: "1", Period: "3" },
    alt: { ArrowLeft: "1", ArrowRight: "3" },
  },
  id: "doom",
  name: "DOOM",
  splash: doomSplash(SPLASH_FRAMES),
  menu: [
    { kind: "play", slug: "new-game", label: "New game" },
    { kind: "level" },
    { kind: "choice", slug: "map", label: "Map", options: DOOM_MAPS, initial: 0 },
    { kind: "top-score" },
    { kind: "instructions", pages: DOOM_INSTRUCTIONS },
  ],
  level: { max: 5, initial: 3 },
  suspend: true,
  storageBytes: 0,
};

/** The built module. Absent until `vp run @hellotimber/nokia-doom#build` has run. */
export const DOOM_WASM_URL = new URL("../dist/doom.wasm", import.meta.url);
/** The built `nokia-game 1` package: the manifest and the module. */
export const DOOM_PACKAGE_URL = new URL("../dist/doom.nokia-game.json", import.meta.url);
/** The splash frames the build writes (`splash.generated.ts`), committed so the manifest needs no build. */
export const DOOM_SPLASH_URL = new URL("./splash.generated.ts", import.meta.url);
