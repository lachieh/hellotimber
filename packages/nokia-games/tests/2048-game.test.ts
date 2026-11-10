import { readFileSync } from "node:fs";
import {
  GAME_DIGITS,
  createRandom,
  decodeBase64,
  localGame,
  sdk,
  unpackFrame,
  validateManifest,
  type GameEffect,
  type GameKey,
  type GameSession,
  type GameStart,
} from "@hellotimber/nokia-games-sdk";
import { describe, expect, it } from "vite-plus/test";
import { splashText } from "../scripts/record-replays";
import { createState, start, type BoardSize, type State2048 } from "../src/2048/engine";
import { WIN_NOTES, create2048 } from "../src/2048/game";
import { draw2048 } from "../src/2048/view";
import { factory2048, game2048 } from "../src/index";
import { rowsOf } from "./support/screen";

const FONTS = { game: GAME_DIGITS };

function startOf(overrides: Partial<GameStart> = {}): GameStart {
  return {
    mode: "",
    level: 1,
    choices: { board: 0 },
    seed: 44530,
    topScore: 0,
    storage: new Uint8Array(0),
    ...overrides,
  };
}

type Rows = readonly (readonly number[])[];

/** A board of tile values (0 = empty), row by row. */
function board(rows: Rows, score = 0): State2048 {
  const cells = rows.flat().map((value) => (value === 0 ? 0 : Math.log2(value)));
  return createState(rows.length as BoardSize, cells, score);
}

/** The screen the view draws for a position: the view's own tests pin its pixels. */
function screenOf(
  state: State2048,
  options: { topScore?: number; winOutline?: boolean } = {},
): string[] {
  const screen = sdk.createScreen();
  draw2048(sdk, screen, {
    state,
    topScore: options.topScore ?? state.score,
    winOutline: options.winOutline ?? false,
  });
  return rowsOf(screen);
}

const shown = (session: GameSession): string[] => rowsOf(session.frame()!);

/** A key pressed and released at one ms: the session delivers a key-down once per press. */
function press(session: GameSession, key: GameKey, at: number): void {
  session.keyDown(key, at);
  session.keyUp(key, at);
}

/** A generator that returns the given draws in order and throws when asked for more. */
function draws(...values: number[]): (() => number) & { readonly taken: () => number } {
  let taken = 0;
  const next = () => {
    if (taken >= values.length) throw new Error("the game drew more than the test scripted");
    return values[taken++]!;
  };
  return Object.assign(next, { taken: () => taken });
}

/** A spawn's two draws: the index among the empty cells in row-major order, then the value. */
const tile = (emptyIndex: number, value: 2 | 4): number[] => [emptyIndex, value === 4 ? 0 : 1];

/** 2048 from a given position with scripted spawns, run by `localGame` like any game. */
function play(rows: Rows, options: { score?: number; draws?: number[]; topScore?: number } = {}) {
  const random = draws(...(options.draws ?? []));
  const module = localGame({
    manifest: game2048.manifest,
    create: (ctx) => create2048(sdk, { ...ctx, random }, board(rows, options.score)),
  });
  const session = module.start(startOf({ topScore: options.topScore ?? 0 }), FONTS);
  return { session, random };
}

const EMPTY_ROW = [0, 0, 0, 0];

const eat = (at: number): GameEffect => ({ kind: "sound", at, sound: "eat" });

describe("a new game", () => {
  it("spawns twice in update(0) and sleeps", () => {
    const session = localGame(game2048).start(startOf(), FONTS);
    const opening = start(4, createRandom(44530));
    expect(opening.cells.filter((cell) => cell !== 0)).toHaveLength(2);
    expect(shown(session)).toEqual(screenOf(opening));
    expect(session.wake()).toBeNull();
    expect(session.drain()).toEqual([]);
    expect(session.failure).toBeUndefined();
  });

  it("is never called while the board is idle", () => {
    const calls: string[] = [];
    const session = localGame({
      manifest: game2048.manifest,
      create(ctx) {
        const game = game2048.create(ctx);
        return {
          update(nowMs) {
            calls.push(`update ${nowMs}`);
            return game.update(nowMs);
          },
          keyDown: (key, nowMs) => game.keyDown!(key, nowMs),
          draw: (screen) => game.draw(screen),
        };
      },
    }).start(startOf(), FONTS);
    const frame = session.frame();
    session.advance(1000);
    session.advance(3_600_000);
    expect(calls).toEqual(["update 0"]);
    expect(session.frame()).toBe(frame);
    expect(session.wake()).toBeNull();
  });

  it("plays 4x4 by default and 3x3 with the Board choice", () => {
    const fourByFour = localGame(game2048).start(startOf({ choices: {} }), FONTS);
    expect(shown(fourByFour)).toEqual(screenOf(start(4, createRandom(44530))));
    const threeByThree = localGame(game2048).start(startOf({ choices: { board: 1 } }), FONTS);
    expect(shown(threeByThree)).toEqual(screenOf(start(3, createRandom(44530))));
  });
});

describe("keys", () => {
  const centre: Rows = [EMPTY_ROW, [0, 2, 0, 0], EMPTY_ROW, EMPTY_ROW];
  const moved: Readonly<Record<"up" | "down" | "left" | "right", Rows>> = {
    up: [[0, 2, 0, 0], EMPTY_ROW, EMPTY_ROW, EMPTY_ROW],
    down: [EMPTY_ROW, EMPTY_ROW, EMPTY_ROW, [0, 2, 0, 0]],
    left: [EMPTY_ROW, [2, 0, 0, 0], EMPTY_ROW, EMPTY_ROW],
    right: [EMPTY_ROW, [0, 0, 0, 2], EMPTY_ROW, EMPTY_ROW],
  };

  it.each([
    ["2", "up"],
    ["up", "up"],
    ["8", "down"],
    ["down", "down"],
    ["4", "left"],
    ["6", "right"],
  ] as const)("%s slides %s on key-down", (key, direction) => {
    const { session } = play(centre);
    session.keyDown(key, 10);
    expect(shown(session)).toEqual(screenOf(board(moved[direction])));
    session.keyUp(key, 40);
    expect(shown(session)).toEqual(screenOf(board(moved[direction])));
    expect(session.wake()).toBe(110);
  });

  it("ignores every other key, which keeps the pending wake", () => {
    const { session, random } = play(centre);
    press(session, "6", 10);
    const frame = session.frame();
    const others: GameKey[] = ["0", "1", "3", "5", "7", "9", "*", "#"];
    others.forEach((key, i) => press(session, key, 20 + i));
    expect(session.frame()).toBe(frame);
    expect(session.wake()).toBe(110);
    expect(random.taken()).toBe(0);
    expect(session.drain()).toEqual([]);
  });
});

describe("a move", () => {
  const centre: Rows = [EMPTY_ROW, [0, 2, 0, 0], EMPTY_ROW, EMPTY_ROW];

  it("asks for a wake 100 ms later, where its tile spawns", () => {
    const { session, random } = play(centre, { draws: tile(3, 2) });
    press(session, "6", 10);
    expect(session.wake()).toBe(110);
    session.advance(109);
    expect(random.taken()).toBe(0);
    expect(shown(session)).toEqual(
      screenOf(board([EMPTY_ROW, [0, 0, 0, 2], EMPTY_ROW, EMPTY_ROW])),
    );
    session.advance(110);
    expect(shown(session)).toEqual(
      screenOf(board([[0, 0, 0, 2], [0, 0, 0, 2], EMPTY_ROW, EMPTY_ROW])),
    );
    expect(session.wake()).toBeNull();
    expect(session.drain()).toEqual([]);
  });

  it("spawns at once when a key comes before the wake, then moves", () => {
    const { session, random } = play(centre, { draws: [...tile(3, 2), ...tile(0, 4)] });
    press(session, "6", 10);
    press(session, "8", 50);
    expect(random.taken()).toBe(2);
    // The two 2s of the right column met at the bottom.
    expect(shown(session)).toEqual(
      screenOf(board([EMPTY_ROW, EMPTY_ROW, EMPTY_ROW, [0, 0, 0, 4]], 4)),
    );
    expect(session.drain()).toEqual([eat(50)]);
    expect(session.wake()).toBe(150);
    session.advance(150);
    expect(shown(session)).toEqual(
      screenOf(board([[4, 0, 0, 0], EMPTY_ROW, EMPTY_ROW, [0, 0, 0, 4]], 4)),
    );
    expect(session.wake()).toBeNull();
  });

  it("that changes nothing does nothing", () => {
    const { session, random } = play([[2, 0, 0, 0], EMPTY_ROW, EMPTY_ROW, EMPTY_ROW]);
    const frame = session.frame();
    press(session, "4", 10);
    press(session, "2", 20);
    expect(session.frame()).toBe(frame);
    expect(session.wake()).toBeNull();
    expect(random.taken()).toBe(0);
    expect(session.drain()).toEqual([]);
  });

  it("that changes nothing after an early spawn leaves no wake", () => {
    const { session, random } = play(centre, { draws: tile(3, 2) });
    press(session, "6", 10);
    press(session, "6", 50);
    expect(random.taken()).toBe(2);
    expect(shown(session)).toEqual(
      screenOf(board([[0, 0, 0, 2], [0, 0, 0, 2], EMPTY_ROW, EMPTY_ROW])),
    );
    expect(session.wake()).toBeNull();
  });

  it("sounds eat once when it merges, however many pairs, and nothing when it only slides", () => {
    const { session } = play([[2, 2, 4, 4], [8, 8, 0, 0], EMPTY_ROW, [0, 0, 0, 2]], {
      draws: tile(1, 2),
    });
    press(session, "2", 10);
    expect(session.drain()).toEqual([]);
    press(session, "4", 300);
    expect(session.drain()).toEqual([eat(300)]);
    expect(shown(session)).toEqual(
      screenOf(board([[4, 8, 0, 0], [16, 2, 0, 0], [2, 0, 0, 0], EMPTY_ROW], 28)),
    );
  });

  it("raises the top score in the HUD once the score passes it", () => {
    const rows: Rows = [[2, 2, 4, 4], EMPTY_ROW, EMPTY_ROW, EMPTY_ROW];
    const after = board([[4, 8, 0, 0], EMPTY_ROW, EMPTY_ROW, EMPTY_ROW], 12);

    const behind = play(rows, { topScore: 12 }).session;
    expect(shown(behind)).toEqual(screenOf(board(rows), { topScore: 12 }));
    press(behind, "4", 10);
    expect(shown(behind)).toEqual(screenOf(after, { topScore: 12 }));

    const ahead = play(rows, { topScore: 11 }).session;
    expect(shown(ahead)).toEqual(screenOf(board(rows), { topScore: 11 }));
    press(ahead, "4", 10);
    expect(shown(ahead)).toEqual(screenOf(after, { topScore: 12 }));
  });
});

describe("the first 2048 tile", () => {
  const before: Rows = [[1024, 1024, 0, 0], EMPTY_ROW, EMPTY_ROW, EMPTY_ROW];
  const won = board([[2048, 2, 0, 0], EMPTY_ROW, EMPTY_ROW, EMPTY_ROW], 2048);
  const notes: GameEffect = { kind: "sound", at: 10, sound: { notes: WIN_NOTES } };

  function win(extraDraws: number[] = []) {
    const game = play(before, { draws: [...tile(0, 2), ...extraDraws] });
    press(game.session, "4", 10);
    return game;
  }

  it("plays three rising notes of 80 ms after the merge's eat", () => {
    expect(WIN_NOTES).toEqual([
      { hz: 1319, ms: 80 },
      { hz: 1568, ms: 80 },
      { hz: 2093, ms: 80 },
    ]);
    const { session } = win();
    expect(session.drain()).toEqual([eat(10), notes]);
  });

  it("blinks filled and outline every 200 ms for ten toggles, then sleeps", () => {
    const { session } = win();
    expect(session.wake()).toBe(110);
    session.advance(110);
    expect(shown(session)).toEqual(screenOf(won));
    for (let toggle = 1; toggle <= 10; toggle++) {
      const at = 10 + 200 * toggle;
      expect(session.wake()).toBe(at);
      session.advance(at - 1);
      expect(shown(session)).toEqual(screenOf(won, { winOutline: toggle % 2 === 0 }));
      session.advance(at);
      expect(shown(session)).toEqual(screenOf(won, { winOutline: toggle % 2 === 1 }));
    }
    expect(session.wake()).toBeNull();
    expect(shown(session)).toEqual(screenOf(won));
    expect(session.drain()).toEqual([eat(10), notes]);
  });

  it("keeps blinking through a key that moves nothing", () => {
    const { session } = win();
    session.advance(250);
    const frame = session.frame();
    press(session, "4", 260);
    press(session, "5", 270);
    expect(session.frame()).toBe(frame);
    expect(session.wake()).toBe(410);
  });

  it("stops blinking at a move, and play goes on", () => {
    const { session } = win(tile(0, 2));
    session.advance(250);
    expect(shown(session)).toEqual(screenOf(won, { winOutline: true }));
    press(session, "8", 310);
    expect(shown(session)).toEqual(
      screenOf(board([EMPTY_ROW, EMPTY_ROW, EMPTY_ROW, [2048, 2, 0, 0]], 2048)),
    );
    expect(session.wake()).toBe(410);
    session.advance(410);
    expect(shown(session)).toEqual(
      screenOf(board([[2, 0, 0, 0], EMPTY_ROW, EMPTY_ROW, [2048, 2, 0, 0]], 2048)),
    );
    expect(session.wake()).toBeNull();
    session.advance(5000);
    expect(session.drain()).toEqual([eat(10), notes]);
  });

  it("is celebrated once: a second 2048 only sounds eat", () => {
    const { session } = play([[2048, 1024, 1024, 0], EMPTY_ROW, EMPTY_ROW, EMPTY_ROW]);
    press(session, "4", 10);
    expect(session.drain()).toEqual([eat(10)]);
    expect(session.wake()).toBe(110);
  });
});

describe("a lost game", () => {
  // Sliding the bottom row left leaves one empty cell; a 2 there leaves no move, a 4 does.
  const before: Rows = [
    [2, 4, 2],
    [4, 2, 4],
    [0, 2, 4],
  ];
  const lost = board(
    [
      [2, 4, 2],
      [4, 2, 4],
      [2, 4, 2],
    ],
    36,
  );
  const crash = (at: number): GameEffect[] => [
    { kind: "sound", at, sound: "crash" },
    { kind: "vibrate", at, ms: 480 },
  ];

  it("crashes and vibrates at the spawn, stands 2000 ms, then is over with the score", () => {
    const { session } = play(before, { score: 36, draws: tile(0, 2) });
    press(session, "4", 10);
    expect(session.drain()).toEqual([]);
    session.advance(110);
    expect(session.drain()).toEqual(crash(110));
    expect(shown(session)).toEqual(screenOf(lost));
    expect(session.wake()).toBe(2110);

    // Keys do nothing while the board stands.
    const frame = session.frame();
    press(session, "6", 500);
    press(session, "2", 600);
    expect(session.frame()).toBe(frame);
    expect(session.wake()).toBe(2110);

    session.advance(2109);
    expect(session.drain()).toEqual([]);
    session.advance(2110);
    expect(session.drain()).toEqual([{ kind: "over", at: 2110, score: 36 }]);
    expect(shown(session)).toEqual(screenOf(lost));
    expect(session.wake()).toBeNull();
    expect(session.failure).toBeUndefined();
  });

  it("is lost at the key when the key brings the spawn forward", () => {
    const { session } = play(before, { score: 36, draws: tile(0, 2) });
    press(session, "4", 10);
    press(session, "2", 60);
    expect(session.drain()).toEqual(crash(60));
    expect(shown(session)).toEqual(screenOf(lost));
    expect(session.wake()).toBe(2060);
    session.advance(2060);
    expect(session.drain()).toEqual([{ kind: "over", at: 2060, score: 36 }]);
  });

  it("goes on while a move is left", () => {
    const { session } = play(before, { score: 36, draws: tile(0, 4) });
    press(session, "4", 10);
    session.advance(110);
    expect(session.drain()).toEqual([]);
    expect(session.wake()).toBeNull();
    press(session, "2", 500);
    expect(session.drain()).toEqual([eat(500)]);
  });
});

describe("the manifest", () => {
  const manifest = game2048.manifest;

  it("is valid and describes 2048's menu", () => {
    expect(validateManifest(manifest)).toEqual(manifest);
    expect(manifest).toMatchObject({
      sdk: 1,
      id: "2048",
      name: "2048",
      suspend: true,
      scores: true,
      storageBytes: 0,
    });
    expect(manifest.level).toBeUndefined();
    expect(manifest.menu).toEqual([
      { kind: "play", slug: "new-game", label: "New game" },
      { kind: "choice", slug: "board", label: "Board", options: ["4x4", "3x3"], initial: 0 },
      { kind: "top-score" },
      { kind: "instructions", pages: [expect.any(String), expect.any(String)] },
    ]);
  });

  it("is the same from the factory each time", () => {
    expect(factory2048(sdk).manifest).toEqual(manifest);
  });

  it("has a splash of five frames over 2250 ms, pinned by goldens/2048/splash.txt", () => {
    const { frames, steps } = manifest.splash;
    expect(frames).toHaveLength(5);
    expect(steps).toEqual([
      { frame: 0, ms: 250 },
      { frame: 1, ms: 250 },
      { frame: 2, ms: 250 },
      { frame: 3, ms: 500 },
      { frame: 4, ms: 1000 },
    ]);
    const golden = readFileSync(new URL("../goldens/2048/splash.txt", import.meta.url), "utf8");
    expect(splashText(manifest)).toBe(golden);
    // The last frame is the fourth with a frame around it.
    const [name, framed] = [frames[3]!, frames[4]!].map((frame) =>
      unpackFrame(decodeBase64(frame)),
    );
    expect(framed!.every((pixel, i) => pixel >= name![i]!)).toBe(true);
    expect(framed).not.toEqual(name);
  });
});
