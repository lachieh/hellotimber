import { readdirSync, readFileSync } from "node:fs";
import { checkReplay, localGame, parseReplay } from "@heywood.dev/nokia-games-sdk";
import { describe, expect, it } from "vite-plus/test";
import {
  GOLDENS_DIR,
  botGoldens,
  goldenFiles,
  inputFilesOnDisk,
  parseInput,
} from "../scripts/record-replays";
import { BLINK_MS, BLINK_TOGGLES, WIN_NOTES } from "../src/2048/game";
import { game2048 } from "../src/index";

const module = localGame(game2048);
const onDisk = readdirSync(GOLDENS_DIR).sort();
const replayFiles = onDisk.filter((name) => name.endsWith(".replay.txt"));
const read = (name: string): string => readFileSync(GOLDENS_DIR + name, "utf8");
const replayOf = (name: string) => parseReplay(read(`${name}.replay.txt`), `${name}.replay.txt`);

describe("goldens/2048", () => {
  it("holds the bot's goldens", () => {
    expect(replayFiles).toEqual(
      expect.arrayContaining([
        "bot-3x3-3310.replay.txt",
        "bot-4x4-44530.replay.txt",
        "fast-keys.replay.txt",
        "fireworks-ready.replay.txt",
      ]),
    );
  });

  it("is what the recorder writes: the splash, the bot's inputs and a replay per input", () => {
    const written = goldenFiles(inputFilesOnDisk());
    expect([...written.keys()].sort()).toEqual(onDisk);
    for (const [name, text] of written) expect(text, name).toBe(read(name));
  });
});

describe.each(replayFiles)("%s", (file) => {
  const replay = parseReplay(read(file), file);

  it("is a replay of 2048 that the game reproduces exactly", () => {
    expect(replay.game).toBe("2048");
    expect(checkReplay(module, replay)?.message).toBeUndefined();
  });

  it("is the same when the host advances every 17 ms, or every ms", () => {
    expect(checkReplay(module, replay, { advanceMs: 17 })?.message).toBeUndefined();
    expect(checkReplay(module, replay, { advanceMs: 1 })?.message).toBeUndefined();
  });

  it("fails the check when the game does anything else", () => {
    // The last effect a ms late: `over`, or the win's notes in a replay that ends before it.
    const later = replay.effects.map((effect, index) =>
      index === replay.effects.length - 1 ? { ...effect, at: effect.at + 1 } : effect,
    );
    expect(checkReplay(module, { ...replay, effects: later })?.message).toMatch(/^effect \d+/);
    expect(checkReplay(module, { ...replay, hash: replay.hash ^ 1 })).toBeDefined();
  });
});

describe("the bot's games", () => {
  const goldens = botGoldens();

  it.each(goldens.map((golden) => [golden.name, golden] as const))(
    "%s ends as the bot's own board did: crash, vibrate, and over 2000 ms later",
    (name, golden) => {
      const replay = replayOf(name);
      const { until, score } = golden.run;
      expect(replay.until).toBe(until);
      expect(replay.effects.slice(-3)).toEqual([
        { kind: "sound", at: until - 2000, sound: "crash" },
        { kind: "vibrate", at: until - 2000, ms: 480 },
        { kind: "over", at: until, score },
      ]);
      // Every key the bot pressed moved the board, so each was played.
      expect(replay.input).toEqual(parseInput(read(`${name}.input.txt`), name).input);
      expect(replay.frames.map((frame) => frame.at)).toEqual(
        expect.arrayContaining([0, until - 2000, until]),
      );
    },
  );

  it("cover both boards, both sides of the top score, and keys ahead of the spawn", () => {
    const by = Object.fromEntries(goldens.map((golden) => [golden.name, golden]));
    expect(replayOf("bot-4x4-44530").start).toMatchObject({ choices: { board: 0 } });
    expect(by["bot-4x4-44530"]!.run.score).toBeGreaterThan(by["bot-4x4-44530"]!.topScore);
    expect(replayOf("bot-3x3-3310").start).toMatchObject({ choices: { board: 1 } });
    expect(by["bot-3x3-3310"]!.run.score).toBeLessThan(by["bot-3x3-3310"]!.topScore);

    const fireworks = replayOf("fireworks-ready");
    expect(fireworks.start.topScore).toBe(0);
    expect(fireworks.effects.at(-1)).toMatchObject({ kind: "over", score: expect.any(Number) });
    expect(by["fireworks-ready"]!.run.score).toBeGreaterThan(0);

    const fast = replayOf("fast-keys");
    const downs = fast.input.filter((key) => key.down);
    expect(downs.every((key, i) => i === 0 || key.at - downs[i - 1]!.at < 100)).toBe(true);
    expect(new Set(downs.map((key) => key.key))).toEqual(new Set(["up", "down", "4", "6"]));
    // Merges sound at the keys, 60 ms apart: no spawn waited for its wake.
    expect(fast.effects.filter((effect) => effect.kind === "sound").length).toBeGreaterThan(20);
  });
});

describe("win", () => {
  const replay = replayOf("win");
  const downs = replay.input.filter((key) => key.down);
  const wonAt = downs.at(-1)!.at;

  it("makes the 2048 tile at its last key: the win notes, once", () => {
    const notes = replay.effects.filter(
      (effect) => effect.kind === "sound" && typeof effect.sound !== "string",
    );
    expect(notes).toEqual([{ kind: "sound", at: wonAt, sound: { notes: WIN_NOTES } }]);
    expect(replay.effects.some((effect) => effect.kind === "over")).toBe(false);
  });

  it("runs the whole blink, and the board then stands", () => {
    expect(replay.until).toBeGreaterThan(wonAt + BLINK_MS * BLINK_TOGGLES);
    expect(replay.frames.at(-1)!.at).toBe(replay.until);
  });
});
