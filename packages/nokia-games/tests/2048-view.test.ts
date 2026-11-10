import { sdk } from "@hellotimber/nokia-games-sdk";
import { describe, expect, it } from "vite-plus/test";
import { createState, type BoardSize } from "../src/2048/engine";
import { draw2048, drawTile, tileOrigin } from "../src/2048/view";
import { blank, place, rowsOf } from "./support/screen";

// Hand-drawn 19×9 tiles, from "2048 on the 84×48 LCD" and the game digits.
const EMPTY = [
  "...................",
  "...................",
  "...................",
  "...................",
  ".........#.........",
  "...................",
  "...................",
  "...................",
  "...................",
];

const TILE_2 = [
  ".#################.",
  "#.................#",
  "#.......###.......#",
  "#.........#.......#",
  "#.......###.......#",
  "#.......#.........#",
  "#.......###.......#",
  "#.................#",
  ".#################.",
];

const TILE_64 = [
  ".#################.",
  "#.................#",
  "#.....###.#.#.....#",
  "#.....#...#.#.....#",
  "#.....###.###.....#",
  "#.....#.#...#.....#",
  "#.....###...#.....#",
  "#.................#",
  ".#################.",
];

const TILE_128 = [
  ".#################.",
  "###################",
  "#####.##...#...####",
  "####..####.#.#.####",
  "#####.##...#...####",
  "#####.##.###.#.####",
  "#####.##...#...####",
  "###################",
  ".#################.",
];

const TILE_2048 = [
  ".#################.",
  "###################",
  "##...#...#.#.#...##",
  "####.#.#.#.#.#.#.##",
  "##...#.#.#...#...##",
  "##.###.#.###.#.#.##",
  "##...#...###.#...##",
  "###################",
  ".#################.",
];

/** The 2048 tile in the other state of the win blink. */
const TILE_2048_OUTLINE = [
  ".#################.",
  "#.................#",
  "#.###.###.#.#.###.#",
  "#...#.#.#.#.#.#.#.#",
  "#.###.#.#.###.###.#",
  "#.#...#.#...#.#.#.#",
  "#.###.###...#.###.#",
  "#.................#",
  ".#################.",
];

/** Five digits fill the 19 columns. */
const TILE_16384 = [
  ".#################.",
  "###################",
  "#.##...#...#...#.#.",
  "..##.#####.#.#.#.#.",
  "#.##...#...#...#...",
  "#.##.#.###.#.#.###.",
  "#.##...#...#...###.",
  "###################",
  ".#################.",
];

/** Six digits stand without gaps: 18 columns from the tile's left edge. */
const TILE_131072 = [
  ".#################.",
  "###################",
  "#.#...#.#.........#",
  "..###...#.#.##.##.#",
  "#.#...#.#.#.#.#...#",
  "#.###.#.#.#.#.#.###",
  "#.#...#.#...#.#...#",
  "###################",
  ".#################.",
];

const RULE = ["#".repeat(84)];

/** A board of tile values (0 = empty), row by row. */
function board(rows: readonly (readonly number[])[], score = 0) {
  const cells = rows.flat().map((value) => (value === 0 ? 0 : Math.log2(value)));
  return createState(rows.length as BoardSize, cells, score);
}

function drawn(
  rows: readonly (readonly number[])[],
  options: { score?: number; topScore?: number; winOutline?: boolean } = {},
): string[] {
  const screen = sdk.createScreen();
  // The view clears what the last frame left.
  screen.fill(0, 0, 84, 48);
  draw2048(sdk, screen, {
    state: board(rows, options.score ?? 0),
    topScore: options.topScore ?? 0,
    winOutline: options.winOutline ?? false,
  });
  return rowsOf(screen);
}

function tile(value: number, filled = value >= 128): string[] {
  const screen = sdk.createScreen();
  drawTile(sdk, screen, 30, 20, value, filled);
  // Nothing is drawn outside the box.
  const inside = rowsOf(screen, 30, 20, 19, 9);
  expect(rowsOf(screen)).toEqual(place(blank(), inside, 30, 20));
  return inside;
}

describe("a tile", () => {
  it("is an outline with open corners and an ink numeral below 128", () => {
    expect(tile(2)).toEqual(TILE_2);
    expect(tile(64)).toEqual(TILE_64);
  });

  it("is filled with a cleared numeral from 128", () => {
    expect(tile(128)).toEqual(TILE_128);
    expect(tile(2048)).toEqual(TILE_2048);
  });

  it("fits five digits edge to edge and six without gaps", () => {
    expect(tile(16384)).toEqual(TILE_16384);
    expect(tile(131072)).toEqual(TILE_131072);
  });

  it("draws either weight when asked: the win blink's two states", () => {
    expect(tile(2048, true)).toEqual(TILE_2048);
    expect(tile(2048, false)).toEqual(TILE_2048_OUTLINE);
  });
});

describe("the 4x4 screen", () => {
  it("puts tile (c, r) at (2 + 20c, 9 + 10r) under the rule, with a dot in each empty cell", () => {
    expect(tileOrigin(4, 0, 0)).toEqual({ x: 2, y: 9 });
    expect(tileOrigin(4, 3, 3)).toEqual({ x: 62, y: 39 });

    let expected = place(blank(), RULE, 0, 6);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) expected = place(expected, EMPTY, 2 + 20 * c, 9 + 10 * r);
    }
    expected = place(expected, TILE_2, 2, 9);
    expected = place(expected, TILE_64, 62, 9);
    expected = place(expected, TILE_128, 22, 19);
    expected = place(expected, TILE_16384, 42, 29);
    expected = place(expected, TILE_131072, 2, 39);
    expected = place(expected, TILE_2048, 62, 39);
    // Score 0 and top score 0: one digit at each end of the HUD.
    const zero = [".###", ".#.#", ".#.#", ".#.#", ".###"];
    expected = place(expected, zero, 0, 0);
    expected = place(expected, zero, 80, 0);

    expect(
      drawn([
        [2, 0, 0, 64],
        [0, 128, 0, 0],
        [0, 0, 16384, 0],
        [131072, 0, 0, 2048],
      ]),
    ).toEqual(expected);
  });

  it("covers x 2..80 and y 9..47 when full", () => {
    const rows = drawn(Array.from({ length: 4 }, () => [128, 128, 128, 128]));
    expect(rows[8]).toBe(".".repeat(84));
    expect(rows[9]).toBe(`..${".#################..".repeat(4)}..`);
    expect(rows[47]).toBe(rows[9]);
    for (const row of rows.slice(10, 17)) {
      expect(row).toMatch(/^\.\.#.*#\.\.\.$/);
      // The 1-px gaps between tiles.
      for (const gap of [21, 41, 61]) expect(row[gap]).toBe(".");
    }
    // The gap rows between tiles.
    for (const y of [18, 28, 38]) expect(rows[y]).toBe(".".repeat(84));
  });

  it("draws the 2048 tiles as outlines in the blink's other state, and no other tile", () => {
    const rows = [
      [2048, 128, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 4096],
    ];
    const filled = drawn(rows);
    const outline = drawn(rows, { winOutline: true });
    expect(filled.slice(9, 18).map((row) => row.slice(2, 21))).toEqual(TILE_2048);
    expect(outline.slice(9, 18).map((row) => row.slice(2, 21))).toEqual(TILE_2048_OUTLINE);
    expect(place(outline, TILE_2048, 2, 9)).toEqual(filled);
  });
});

describe("the HUD", () => {
  it("draws the score from x 0 and the top score right-aligned to x 83, over a rule at y 6", () => {
    const rows = drawn(
      Array.from({ length: 4 }, () => [0, 0, 0, 0]),
      { score: 20, topScore: 1024 },
    );
    const score = [".###.###", "...#.#.#", ".###.#.#", ".#...#.#", ".###.###"];
    const top = [
      "..#..###.###.#.#",
      ".##..#.#...#.#.#",
      "..#..#.#.###.###",
      "..#..#.#.#.....#",
      "..#..###.###...#",
    ];
    expect(rows.slice(0, 5)).toEqual(score.map((row, i) => row + ".".repeat(60) + top[i]));
    expect(rows[5]).toBe(".".repeat(84));
    expect(rows[6]).toBe("#".repeat(84));
    expect(rows[7]).toBe(".".repeat(84));
  });

  it("has no leading zeros and holds seven digits a side", () => {
    const rows = drawn(
      Array.from({ length: 4 }, () => [0, 0, 0, 0]),
      { score: 3932156, topScore: 3932156 },
    );
    expect(rows[0]!.slice(0, 28)).toBe(rows[0]!.slice(56));
    expect(rows[0]!.slice(28, 56)).toBe(".".repeat(28));
  });
});

describe("the 3x3 screen", () => {
  it("puts the same tiles at (12 + 20c, 14 + 10r)", () => {
    expect(tileOrigin(3, 0, 0)).toEqual({ x: 12, y: 14 });
    expect(tileOrigin(3, 2, 2)).toEqual({ x: 52, y: 34 });

    let expected = place(blank(), RULE, 0, 6);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) expected = place(expected, EMPTY, 12 + 20 * c, 14 + 10 * r);
    }
    expected = place(expected, TILE_2, 12, 14);
    expected = place(expected, TILE_128, 32, 24);
    expected = place(expected, TILE_64, 52, 34);
    const zero = [".###", ".#.#", ".#.#", ".#.#", ".###"];
    expected = place(place(expected, zero, 0, 0), zero, 80, 0);

    expect(
      drawn([
        [2, 0, 0],
        [0, 128, 0],
        [0, 0, 64],
      ]),
    ).toEqual(expected);
  });
});
