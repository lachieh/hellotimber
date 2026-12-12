// Writes 2048's goldens (plan 28, Task 6): `goldens/2048/splash.txt` from the manifest, the bot's
// five `<name>.input.txt` files, and one `<name>.replay.txt` per input file, recorded from the
// game. An input file is a replay's header (start, `input`, `until`, `note`); a replay copied
// from the demo becomes a golden by saving it as `<name>.input.txt` and running this.
//
//   mise exec -- vp run @heywood.dev/nokia-games#replays
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  decodeBase64,
  localGame,
  parseReplay,
  recordReplay,
  serializeReplay,
  unpackFrame,
  type GameManifest,
  type GameReplay,
  type GameStart,
} from "@heywood.dev/nokia-games-sdk";
import { game2048 } from "../src/index";
import { SCROLL_KEYS, botRun, type BotOptions, type BotRun } from "./bot-2048";

export const GOLDENS_DIR = fileURLToPath(new URL("../goldens/2048/", import.meta.url));
export const SPLASH_FILE = "splash.txt";
const INPUT_SUFFIX = ".input.txt";
const REPLAY_SUFFIX = ".replay.txt";

/** The sections `parseReplay` wants after a header, empty. */
const NO_EXPECTATIONS = "\n@effects\n\n@frames\n\n@hash fnv1a32 0x00000000\n";

// --- the splash ------------------------------------------------------------------------------

/** A manifest's splash as text: its steps, then each frame as 48 rows of `#` and `.`. */
export function splashText(manifest: GameManifest): string {
  const { frames, steps } = manifest.splash;
  const lines = [
    "game-splash 1",
    `game: ${manifest.id}`,
    `steps: ${steps.map((step) => `${step.frame}:${step.ms}`).join(" ")}`,
  ];
  frames.forEach((frame, index) => {
    const pixels = unpackFrame(decodeBase64(frame));
    lines.push("", `frame ${index}`);
    for (let y = 0; y < 48; y++) {
      let row = "";
      for (let x = 0; x < 84; x++) row += pixels[y * 84 + x] === 1 ? "#" : ".";
      lines.push(row);
    }
  });
  return `${lines.join("\n")}\n`;
}

// --- input files -----------------------------------------------------------------------------

/** What an input file holds: a replay without its expectations. */
export type ReplayInput = Pick<GameReplay, "game" | "start" | "input" | "until" | "note">;

/** Reads an input file: a replay's header, or a whole replay whose expectations are ignored. */
export function parseInput(text: string, file: string): ReplayInput {
  const header = text.split("\n\n")[0]!.replace(/\n$/, "");
  const { game, start, input, until, note } = parseReplay(`${header}\n${NO_EXPECTATIONS}`, file);
  return { game, start, input, until, note };
}

export function inputText(input: ReplayInput): string {
  const replay = serializeReplay({ ...input, effects: [], frames: [], hash: 0 });
  return `${replay.split("\n\n")[0]}\n`;
}

/** The replay of the game played from an input file's text. */
export function recordGolden(text: string, file: string): string {
  const { game, start, input, until, note } = parseInput(text, file);
  if (game !== game2048.manifest.id) throw new Error(`${file}: a replay of ${game}, not of 2048`);
  return serializeReplay(recordReplay(localGame(game2048), start, input, until, { note }));
}

// --- the bot's goldens -----------------------------------------------------------------------

export interface BotGolden {
  readonly name: string;
  readonly options: BotOptions;
  readonly topScore: number;
  readonly run: BotRun;
  readonly note: string;
}

const EVERY_MS = 500;
/** Shorter than the spawn's 100 ms, so every key lands before the pending spawn. */
const FAST_MS = 60;
export function botGoldens(): BotGolden[] {
  const golden = (name: string, options: BotOptions, topScore: number, about: string) => {
    const run = botRun(options);
    const note = `greedy corner bot every ${options.everyMs} ms, seed ${options.seed}, to game over: ${about}`;
    return { name, options, topScore, run, note };
  };
  return [
    golden(
      "bot-4x4-44530",
      { seed: 44530, size: 4, everyMs: EVERY_MS },
      1000,
      "passes the top score of 1000 on the way.",
    ),
    golden(
      "bot-3x3-3310",
      { seed: 3310, size: 3, everyMs: EVERY_MS },
      9999,
      "the 3x3 board, short of the top score.",
    ),
    golden(
      "fast-keys",
      { seed: 5, size: 4, everyMs: FAST_MS, keys: SCROLL_KEYS },
      0,
      "keys land before pending spawns; up and down are the scroll keys.",
    ),
    golden(
      "fireworks-ready",
      { seed: 7, size: 3, everyMs: EVERY_MS },
      0,
      "a score that beats the top score of 0.",
    ),
  ];
}

function startOf(golden: BotGolden): GameStart {
  return {
    mode: "",
    level: 1,
    choices: { board: golden.options.size === 3 ? 1 : 0 },
    seed: golden.options.seed,
    topScore: golden.topScore,
    storage: new Uint8Array(0),
  };
}

/** The bot's input files by file name. */
export function botInputFiles(): Map<string, string> {
  const files = new Map<string, string>();
  for (const golden of botGoldens()) {
    const { input, until } = golden.run;
    const header = [
      "game-replay 1",
      `game: ${game2048.manifest.id}`,
      `seed: ${golden.options.seed}`,
      "level: 1",
      "mode:",
      `choices: board=${startOf(golden).choices.board}`,
      `top-score: ${golden.topScore}`,
      "storage:",
      `input: ${input}`,
      `until: ${until}`,
      `note: ${golden.note}`,
      "",
    ].join("\n");
    // Through the parser, so the file is in the canonical form or the recorder stops here.
    files.set(`${golden.name}${INPUT_SUFFIX}`, inputText(parseInput(header, golden.name)));
  }
  return files;
}

/**
 * Every generated file of `goldens/2048/` by name: the splash, the bot's inputs, and the replay of
 * each input file, the bot's and any other `inputs` given (file name to text).
 */
export function goldenFiles(inputs: ReadonlyMap<string, string> = new Map()): Map<string, string> {
  const files = new Map<string, string>([[SPLASH_FILE, splashText(game2048.manifest)]]);
  const all = new Map([...inputs, ...botInputFiles()]);
  for (const [name, text] of [...all].sort(([a], [b]) => (a < b ? -1 : 1))) {
    files.set(name, text);
    files.set(name.replace(INPUT_SUFFIX, REPLAY_SUFFIX), recordGolden(text, name));
  }
  return files;
}

/** The input files on disk, by file name. */
export function inputFilesOnDisk(): Map<string, string> {
  const files = new Map<string, string>();
  for (const name of readdirSync(GOLDENS_DIR).sort()) {
    if (name.endsWith(INPUT_SUFFIX)) files.set(name, readFileSync(GOLDENS_DIR + name, "utf8"));
  }
  return files;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync(GOLDENS_DIR, { recursive: true });
  let written = 0;
  for (const [name, text] of goldenFiles(inputFilesOnDisk())) {
    let previous = "";
    try {
      previous = readFileSync(GOLDENS_DIR + name, "utf8");
    } catch {
      // first run
    }
    if (previous === text) continue;
    writeFileSync(GOLDENS_DIR + name, text);
    console.log(`wrote goldens/2048/${name}`);
    written++;
  }
  console.log(
    written === 0 ? "goldens/2048: up to date" : `goldens/2048: ${written} files written`,
  );
}
