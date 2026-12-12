// Writes the example user packages (plan 28 D14, Task 9) and what is made with them:
//
//   examples/2048.nokia-game.json   `src/2048/user.ts` bundled to one import-free script
//   examples/dot.nokia-game.json    `examples/dot/dot.wat` compiled, with `examples/dot/splash.txt`
//   src/generated/dot.ts            the compiled module as `dotWasm`
//   goldens/dot/bot.replay.txt      the bot's game (`scripts/bot-dot.ts`), recorded from the module
//
//   mise exec -- vp run @heywood.dev/nokia-games#export-packages
//
// This imports nothing from `src/index.ts`, which reads the files written here.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  GAME_PACKAGE_FORMAT,
  GameScreen,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  encodeBase64,
  localGame,
  recordReplay,
  sdk,
  serializeReplay,
  validateManifest,
  wasmGame,
  type GameManifest,
  type GameSplash,
  type GameStart,
} from "@heywood.dev/nokia-games-sdk";
import { build } from "vite-plus";
import { compile } from "watr";
import { factory2048 } from "../src/2048/user";
import { dotBotRun, type DotBotRun } from "./bot-dot";

export const PACKAGE_ROOT = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string): string => readFileSync(PACKAGE_ROOT + path, "utf8");

export const PACKAGE_2048_FILE = "examples/2048.nokia-game.json";
export const PACKAGE_DOT_FILE = "examples/dot.nokia-game.json";
export const DOT_WAT_FILE = "examples/dot/dot.wat";
export const DOT_SPLASH_FILE = "examples/dot/splash.txt";
export const DOT_MODULE_FILE = "src/generated/dot.ts";
export const DOT_REPLAY_FILE = "goldens/dot/bot.replay.txt";

const COMMAND = "vp run @heywood.dev/nokia-games#export-packages";
/** The bundle's own name for its exports; it stays inside the script. */
const BUNDLE_NAME = "Game2048";

/** The formatter's line width (`vp fmt`'s default). */
const PRINT_WIDTH = 100;

/**
 * JSON as `vp fmt` leaves it, so `vp check` and this script agree on the files: two-space
 * indents, and a list of plain values on one line where the line fits. `used` is what the line
 * already holds before the value, and what follows it.
 */
function jsonText(value: unknown, indent = "", used = 0): string {
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    if (value.every((item) => typeof item !== "object" || item === null)) {
      const line = `[${value.map((item) => JSON.stringify(item)).join(", ")}]`;
      if (used + line.length <= PRINT_WIDTH) return line;
    }
    const items = value.map((item) => `${inner}${jsonText(item, inner, inner.length + 1)}`);
    return `[\n${items.join(",\n")}\n${indent}]`;
  }
  const entries = Object.entries(value).map(([key, item]) => {
    const head = `${inner}${JSON.stringify(key)}: `;
    return `${head}${jsonText(item, inner, head.length + 1)}`;
  });
  return entries.length === 0 ? "{}" : `{\n${entries.join(",\n")}\n${indent}}`;
}

function packageText(manifest: GameManifest, code: { js: string } | { wasm: string }): string {
  return `${jsonText({ format: GAME_PACKAGE_FORMAT, manifest, ...code })}\n`;
}

// --- 2048 ------------------------------------------------------------------------------------

/**
 * `src/2048/user.ts` and the files it imports as one script whose completion value is
 * `factory2048`: what a sandbox compartment's `evaluate` returns.
 */
export async function script2048(): Promise<string> {
  const built = await build({
    configFile: false,
    root: PACKAGE_ROOT,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      lib: { entry: "src/2048/user.ts", formats: ["iife"], name: BUNDLE_NAME },
      // The source has only type imports of the SDK; a runtime one would survive as a global
      // the script does not have, and `tests/packages.test.ts` fails the bundle for it.
      rollupOptions: { external: [/^@heywood\.dev\/nokia-games-sdk/] },
    },
  });
  const outputs = (Array.isArray(built) ? built : [built]).flatMap((result) =>
    "output" in result ? result.output : [],
  );
  const [chunk] = outputs;
  if (outputs.length !== 1 || chunk?.type !== "chunk") {
    throw new Error(`Expected the 2048 bundle to be one script, not ${outputs.length} files`);
  }
  return `(() => {\n${chunk.code.trimEnd()}\nreturn ${BUNDLE_NAME}.factory2048;\n})();\n`;
}

// --- Dot -------------------------------------------------------------------------------------

/** Reads `game-splash 1` text (what the `replays` script writes for 2048): steps, then frames. */
export function parseSplash(text: string, file: string): { game: string; splash: GameSplash } {
  const fail = (line: number, problem: string): never => {
    throw new Error(`${file}:${line + 1}: ${problem}`);
  };
  const lines = text.replace(/\n$/, "").split("\n");
  if (lines[0] !== "game-splash 1") fail(0, 'expected "game-splash 1"');
  const game = /^game: (.+)$/.exec(lines[1] ?? "")?.[1] ?? fail(1, 'expected "game: <id>"');
  const stepsText =
    /^steps: (.+)$/.exec(lines[2] ?? "")?.[1] ?? fail(2, 'expected "steps: <frame>:<ms> …"');
  const steps = stepsText.split(" ").map((token) => {
    const match = /^(\d+):(\d+)$/.exec(token) ?? fail(2, `${token} is not a step such as 0:500`);
    return { frame: Number(match[1]), ms: Number(match[2]) };
  });

  const frames: string[] = [];
  for (let at = 3; at < lines.length; at += SCREEN_HEIGHT + 2) {
    if (lines[at] !== "") fail(at, "expected an empty line before a frame");
    if (lines[at + 1] !== `frame ${frames.length}`)
      fail(at + 1, `expected "frame ${frames.length}"`);
    const screen = new GameScreen();
    for (let y = 0; y < SCREEN_HEIGHT; y++) {
      const row = lines[at + 2 + y] ?? "";
      if (!/^[#.]*$/.test(row) || row.length !== SCREEN_WIDTH) {
        fail(at + 2 + y, `expected a row of ${SCREEN_WIDTH} "#" and "."`);
      }
      for (let x = 0; x < SCREEN_WIDTH; x++)
        screen.pixels[y * SCREEN_WIDTH + x] = row[x] === "#" ? 1 : 0;
    }
    frames.push(sdk.encodeFrame(screen));
  }
  return { game, splash: { frames, steps } };
}

/** Dot's manifest: its splash is the art of `examples/dot/splash.txt`. */
export function dotManifest(): GameManifest {
  const { game, splash } = parseSplash(read(DOT_SPLASH_FILE), DOT_SPLASH_FILE);
  return validateManifest({
    sdk: 1,
    id: game,
    name: "Dot",
    splash,
    menu: [
      { kind: "play", slug: "new-game", label: "New game" },
      { kind: "top-score" },
      {
        kind: "instructions",
        pages: [
          "Move the dot with keys 2, 4, 6 and 8. It comes back on the other side at an edge.",
          "Reach the blinking target to score. The game lasts 30 seconds.",
        ],
      },
    ],
  });
}

/** `examples/dot/dot.wat` compiled. */
export function compileDot(): Uint8Array {
  return compile(read(DOT_WAT_FILE));
}

/** The golden's game: a key every 200 ms, so some land on the blink's wakes. */
export const DOT_BOT = { seed: 3310, everyMs: 200, topScore: 3 } as const;

export function dotBot(): DotBotRun {
  return dotBotRun(DOT_BOT.seed, DOT_BOT.everyMs);
}

function dotReplay(manifest: GameManifest, wasm: Uint8Array): string {
  const start: GameStart = {
    mode: "",
    level: 1,
    choices: {},
    seed: DOT_BOT.seed,
    topScore: DOT_BOT.topScore,
    storage: new Uint8Array(0),
  };
  const { input, until } = dotBot();
  const note = `a bot stepping to each target every ${DOT_BOT.everyMs} ms, seed ${DOT_BOT.seed}, to the game's end.`;
  return serializeReplay(
    recordReplay(localGame(wasmGame(manifest, wasm)), start, input, until, { note }),
  );
}

function dotModule(base64: string): string {
  return [
    `// Generated by scripts/export-packages.ts from ${DOT_WAT_FILE}.`,
    `// Do not edit: run \`${COMMAND}\`.`,
    'import { decodeBase64 } from "@heywood.dev/nokia-games-sdk";',
    "",
    "/** Dot, the Wasm example game (ABI v1): the compiled module's bytes. */",
    "export const dotWasm: Uint8Array = /* @__PURE__ */ decodeBase64(",
    `  ${JSON.stringify(base64)},`,
    ");",
    "",
  ].join("\n");
}

// --- the files -------------------------------------------------------------------------------

/** Every generated file by its path under the package, with its text. */
export async function exportedFiles(): Promise<Map<string, string>> {
  const manifest2048 = validateManifest(factory2048(sdk).manifest);
  const dot = dotManifest();
  const wasm = compileDot();
  const base64 = encodeBase64(wasm);
  return new Map([
    [PACKAGE_2048_FILE, packageText(manifest2048, { js: await script2048() })],
    [PACKAGE_DOT_FILE, packageText(dot, { wasm: base64 })],
    [DOT_MODULE_FILE, dotModule(base64)],
    [DOT_REPLAY_FILE, dotReplay(dot, wasm)],
  ]);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let written = 0;
  for (const [path, text] of await exportedFiles()) {
    let previous = "";
    try {
      previous = read(path);
    } catch {
      // first run
    }
    if (previous === text) continue;
    mkdirSync(dirname(PACKAGE_ROOT + path), { recursive: true });
    writeFileSync(PACKAGE_ROOT + path, text);
    console.log(`wrote ${path}`);
    written++;
  }
  console.log(written === 0 ? "example packages: up to date" : `${written} files written`);
}
