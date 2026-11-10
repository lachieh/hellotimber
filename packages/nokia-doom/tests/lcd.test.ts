import { existsSync, readFileSync } from "node:fs";
import { GAME_DIGITS, localGame, wasmGame } from "@hellotimber/nokia-games-sdk";
import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_START, parseKeys, playSession } from "../scripts/session.ts";
import { DOOM_MANIFEST, DOOM_WASM_URL } from "../src/index.ts";

// The module holds the WAD, so it is built, not committed (plan 34 D5).
const built = existsSync(DOOM_WASM_URL);
const suite = (name: string): string =>
  built
    ? name
    : `${name} (skipped: dist/doom.wasm is absent; run \`vp run @hellotimber/nokia-doom#build\`)`;

const WIDTH = 84;
const HEIGHT = 48;
const SOURCE_WIDTH = 320;
const SOURCE_HEIGHT = 200;
/** The HUD's rows: five-pixel digits with a clear pixel above and below. */
const STRIP_TOP = HEIGHT - 7;
/** The automap's rows of the engine's frame, and the LCD rows that hold any of them. */
const LINES_HEIGHT = 160;
const LINES_ROWS = Math.ceil((LINES_HEIGHT * HEIGHT) / SOURCE_HEIGHT);

interface LcdExports {
  memory: WebAssembly.Memory;
  lcd_test_screen(): number;
  lcd_test_palette(): number;
  lcd_test_convert(): number;
  lcd_test_convert_lines(): number;
  lcd_test_hud(health: number, ammo: number, strip: number): number;
}

type Colour = readonly [number, number, number];
type Screen = (x: number, y: number) => number;

const GREYS: readonly Colour[] = Array.from({ length: 256 }, (_, i) => [i, i, i]);
const BLACK: Screen = () => 0;
const WHITE: Screen = () => 255;
/** Index 0 at the left edge to 255 at the right. */
const ACROSS: Screen = (x) => Math.round((x * 255) / (SOURCE_WIDTH - 1));
const DOWN: Screen = (_, y) => Math.round((y * 255) / (SOURCE_HEIGHT - 1));

/** The LCD's rows as text: `#` ink, `.` clear. */
function rows(packed: Uint8Array): string[] {
  return Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      const bit = y * WIDTH + x;
      return packed[bit >> 3]! & (0x80 >> (bit & 7)) ? "#" : ".";
    }).join(""),
  );
}

const inkOf = (text: string): number => text.replaceAll(".", "").length;
const ink = (packed: Uint8Array): number => inkOf(rows(packed).join(""));
const columnInk = (packed: Uint8Array): number[] => {
  const lines = rows(packed);
  return Array.from({ length: WIDTH }, (_, x) => inkOf(lines.map((line) => line[x]).join("")));
};

describe.skipIf(!built)(suite("the LCD conversion on fixed frames"), () => {
  const wasm = built ? new Uint8Array(readFileSync(DOOM_WASM_URL)) : new Uint8Array(0);

  /** A fresh instance: the conversion needs no engine, so `update` is never called. */
  function lcd() {
    const module = new WebAssembly.Module(wasm);
    const nokia: Record<string, () => number> = {};
    for (const entry of WebAssembly.Module.imports(module)) nokia[entry.name] = () => 0;
    const exports = new WebAssembly.Instance(module, { nokia }).exports as unknown as LcdExports;
    const bytes = (at: number, length: number): Uint8Array =>
      new Uint8Array(exports.memory.buffer, at, length);
    const fill = (screen: Screen, palette: readonly Colour[]): void => {
      const pixels = bytes(exports.lcd_test_screen(), SOURCE_WIDTH * SOURCE_HEIGHT);
      for (let y = 0; y < SOURCE_HEIGHT; y++) {
        for (let x = 0; x < SOURCE_WIDTH; x++) pixels[y * SOURCE_WIDTH + x] = screen(x, y);
      }
      bytes(exports.lcd_test_palette(), 768).set(palette.flat());
    };
    return {
      convert: (screen: Screen, palette: readonly Colour[] = GREYS): Uint8Array => {
        fill(screen, palette);
        return bytes(exports.lcd_test_convert(), 504).slice();
      },
      lines: (screen: Screen, palette: readonly Colour[] = GREYS): Uint8Array => {
        fill(screen, palette);
        return bytes(exports.lcd_test_convert_lines(), 504).slice();
      },
      hud: (health: number, ammo: number, strip = false): Uint8Array => {
        return bytes(exports.lcd_test_hud(health, ammo, strip ? 1 : 0), 504).slice();
      },
    };
  }

  it("inks every pixel of a black frame and none of a white one", () => {
    const { convert } = lcd();
    expect(ink(convert(BLACK))).toBe(WIDTH * HEIGHT);
    expect(ink(convert(WHITE))).toBe(0);
  });

  it("reads black and white from the palette, not from the indices", () => {
    const { convert } = lcd();
    const inverse = [...GREYS].reverse();
    expect(ink(convert(BLACK, inverse))).toBe(0);
    expect(ink(convert(WHITE, inverse))).toBe(WIDTH * HEIGHT);
  });

  it("gives a flat grey one even tone", () => {
    const { convert } = lcd();
    for (const grey of [40, 128, 215]) {
      const lines = rows(convert(() => grey));
      const blocks = new Set<number>();
      for (let y = 0; y < HEIGHT; y += 2) {
        for (let x = 0; x < WIDTH; x += 2) {
          blocks.add(inkOf(lines[y]!.slice(x, x + 2) + lines[y + 1]!.slice(x, x + 2)));
        }
      }
      expect([...blocks], `grey ${grey}`).toHaveLength(1);
    }
  });

  it("inks a gradient less and less from its dark end to its light end", () => {
    const { convert } = lcd();
    const across = columnInk(convert(ACROSS));
    expect(across[0]).toBe(HEIGHT);
    expect(across.at(-1)).toBe(0);
    // A checkerboard column holds half its pixels, and columns only ever lose ink in pairs.
    expect(new Set(across)).toEqual(new Set([HEIGHT, HEIGHT / 2, 0]));
    expect(across).toEqual([...across].sort((a, b) => b - a));

    const down = rows(convert(DOWN)).map(inkOf);
    expect(down[0]).toBe(WIDTH);
    expect(down.at(-1)).toBe(0);
    expect(new Set(down)).toEqual(new Set([WIDTH, WIDTH / 2, 0]));
    expect(down).toEqual([...down].sort((a, b) => b - a));
  });

  it("follows the palette: darker inks more, lighter less, and Doom's red tint shows", () => {
    const { convert } = lcd();
    const plain = convert(ACROSS);
    const dark = convert(
      ACROSS,
      GREYS.map(([r, g, b]) => [r >> 1, g >> 1, b >> 1]),
    );
    const light = convert(
      ACROSS,
      GREYS.map(([r, g, b]) => [128 + (r >> 1), 128 + (g >> 1), 128 + (b >> 1)]),
    );
    expect(ink(dark)).toBeGreaterThan(ink(plain));
    expect(ink(light)).toBeLessThan(ink(plain));

    // The palette of a hit: every colour 4/9 of the way to red, as ST_doPaletteStuff picks.
    const hurt = convert(
      ACROSS,
      GREYS.map(([r, g, b]) => [
        (r + ((255 - r) * 4) / 9) | 0,
        ((g * 5) / 9) | 0,
        ((b * 5) / 9) | 0,
      ]),
    );
    expect(hurt).not.toEqual(plain);
  });

  it("counts a colour as lighter than the grey of its luminance", () => {
    const { convert } = lcd();
    // Red at luminance 77 on a ground of grey 77: the left half is the colour.
    const palette: Colour[] = GREYS.map(() => [77, 77, 77]);
    palette[1] = [255, 0, 0];
    const columns = columnInk(convert((x) => (x < SOURCE_WIDTH / 2 ? 1 : 0), palette));
    const left = columns.slice(0, WIDTH / 2).reduce((a, b) => a + b);
    const right = columns.slice(WIDTH / 2).reduce((a, b) => a + b);
    expect(left).toBeLessThan(right);
  });

  it("is a function of the frame and the palette alone", () => {
    const { convert } = lcd();
    const first = convert(ACROSS);
    convert(DOWN, [...GREYS].reverse());
    expect(convert(ACROSS)).toEqual(first);
    expect(lcd().convert(ACROSS)).toEqual(first);
    // The same picture through other indices.
    expect(convert((x, y) => 255 - ACROSS(x, y), [...GREYS].reverse())).toEqual(first);
  });

  it("keeps a wall's edge where it is: a dark half and a light half meet in one column", () => {
    const { convert } = lcd();
    const columns = columnInk(convert((x) => (x < SOURCE_WIDTH / 2 ? 60 : 200)));
    expect(columns.slice(0, WIDTH / 2 - 1).every((count) => count >= HEIGHT / 2)).toBe(true);
    expect(columns.slice(WIDTH / 2 + 1).every((count) => count <= HEIGHT / 2)).toBe(true);
    expect(columns[WIDTH / 2 - 1]!).toBeGreaterThan(columns[WIDTH / 2]!);
  });

  describe("a line drawing", () => {
    it("keeps a line one pixel wide whole, as ink on a clear ground", () => {
      const { lines } = lcd();
      // A diagonal across the automap's rows, and nothing else.
      const drawn = rows(lines((x, y) => (y < LINES_HEIGHT && x === y * 2 ? 176 : 0)));
      for (let y = 0; y < LINES_ROWS; y++) {
        const count = inkOf(drawn[y]!);
        expect(count, `row ${y}`).toBeGreaterThanOrEqual(1);
        expect(count, `row ${y}`).toBeLessThanOrEqual(4);
      }
      expect(inkOf(drawn.slice(LINES_ROWS).join(""))).toBe(0);
    });

    it("reads nothing under the automap's rows, where the engine draws its status bar", () => {
      const { lines } = lcd();
      const drawn = rows(lines((_, y) => (y >= LINES_HEIGHT ? 255 : 0)));
      expect(inkOf(drawn.join(""))).toBe(0);
    });

    it("leaves a dim pixel out", () => {
      const { lines } = lcd();
      expect(ink(lines(() => 20))).toBe(0);
    });

    it("draws the same lines through a palette a hit has reddened", () => {
      const { lines } = lcd();
      // Doom's damage palettes blend every colour towards red; here by a half.
      const hurt = GREYS.map(([r, g, b]): Colour => [(r + 255) >> 1, g >> 1, b >> 1]);
      const diagonal = (x: number, y: number) => (y < LINES_HEIGHT && x === y * 2 ? 176 : 0);
      expect([...lines(diagonal, hurt)]).toEqual([...lines(diagonal)]);
    });
  });

  describe("the HUD", () => {
    const strip = (packed: Uint8Array): string[] => rows(packed).slice(STRIP_TOP);

    it("draws health behind a cross at the left and ammunition at the right", () => {
      const game = lcd();
      game.convert(WHITE);
      const drawn = strip(game.hud(100, 50));
      expect(drawn.map((line) => line.slice(0, 17))).toEqual([
        ".................",
        "......#..###.###.",
        "..#..##..#.#.#.#.",
        ".###..#..#.#.#.#.",
        "..#...#..#.#.#.#.",
        ".....###.###.###.",
        ".................",
      ]);
      expect(drawn.map((line) => line.slice(-10))).toEqual([
        "..........",
        "..###.###.",
        "..#...#.#.",
        "..###.#.#.",
        "....#.#.#.",
        "..###.###.",
        "..........",
      ]);
    });

    it("clears only the patches under its numbers", () => {
      const game = lcd();
      game.convert(BLACK);
      const drawn = rows(game.hud(7, 123));
      // "+7" is two glyphs and "123" three, each three wide with a clear pixel around.
      for (const line of drawn.slice(STRIP_TOP)) {
        expect(line.slice(9, WIDTH - 13)).toBe("#".repeat(WIDTH - 22));
        expect(line[0]).toBe(".");
        expect(line.at(-1)).toBe(".");
      }
      expect(inkOf(drawn.slice(0, STRIP_TOP).join(""))).toBe(WIDTH * STRIP_TOP);
    });

    it("shows every digit, apart from each other", () => {
      const game = lcd();
      game.convert(WHITE);
      const glyphs = new Set<string>();
      for (const number of [102, 345, 678, 999]) {
        const drawn = strip(game.hud(number, -1));
        for (const left of [5, 9, 13]) {
          glyphs.add(drawn.map((line) => line.slice(left, left + 3)).join("/"));
        }
      }
      expect(glyphs.size).toBe(10);
    });

    it("draws no ammunition for a weapon that uses none, and clamps to 0..999", () => {
      const game = lcd();
      game.convert(WHITE);
      const fist = strip(game.hud(100, -1));
      expect(inkOf(fist.map((line) => line.slice(WIDTH / 2)).join(""))).toBe(0);

      game.convert(WHITE);
      const over = game.hud(5000, 5000);
      game.convert(WHITE);
      expect(over).toEqual(game.hud(999, 999));
      game.convert(WHITE);
      const under = game.hud(-20, 0);
      game.convert(WHITE);
      expect(under).toEqual(game.hud(0, 0));
    });

    it("clears the whole strip when asked", () => {
      const game = lcd();
      game.convert(BLACK);
      const drawn = strip(game.hud(100, 50, true));
      game.convert(WHITE);
      expect(drawn).toEqual(strip(game.hud(100, 50)));
    });
  });
});

describe.skipIf(!built)(suite("the LCD in a session"), () => {
  const wasm = built ? new Uint8Array(readFileSync(DOOM_WASM_URL)) : new Uint8Array(0);
  const play = (keys: string, until: number) =>
    playSession(localGame(wasmGame(DOOM_MANIFEST, wasm)), DEFAULT_START, parseKeys(keys), until, {
      game: GAME_DIGITS,
    });

  /** The HUD of a pistol start, as the fixed-frame tests draw it. */
  const START_HUD = [
    "......#..###.###.",
    "..#..##..#.#.#.#.",
    ".###..#..#.#.#.#.",
    "..#...#..#.#.#.#.",
    ".....###.###.###.",
  ];

  it("shows the view at full size: the weapon reaches the bottom rows, between the numbers", () => {
    const frame = rows(play("", 1000).at(-1)!.frame);
    // With a status bar the bottom 32 of 200 rows would be its panel, the same in every column.
    const below = frame.slice(STRIP_TOP).map((line) => line.slice(20, WIDTH - 12));
    expect(new Set(below.join("")).size).toBe(2);
    expect(frame.slice(STRIP_TOP + 1, HEIGHT - 1).map((line) => line.slice(0, 17))).toEqual(
      START_HUD,
    );
  });

  it("holds still while the view does", () => {
    // A session reports a frame only when it differs from the one before.
    const frames = play("", 3000);
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.filter((frame) => frame.at >= 1000)).toHaveLength(0);
  });

  it("draws the automap as lines over a clear strip with the HUD", () => {
    const frame = rows(play("500:*+ 700:*-", 1500).at(-1)!.frame);
    const map = frame.slice(0, LINES_ROWS).join("");
    // Lines, not tones: little ink, and some.
    expect(inkOf(map)).toBeGreaterThan(20);
    expect(inkOf(map)).toBeLessThan(600);
    expect(inkOf(frame.slice(LINES_ROWS, STRIP_TOP + 1).join(""))).toBe(0);
    expect(frame.slice(STRIP_TOP + 1, HEIGHT - 1).map((line) => line.slice(0, 17))).toEqual(
      START_HUD,
    );
    expect(
      inkOf(
        frame
          .slice(STRIP_TOP)
          .map((line) => line.slice(17, WIDTH - 9))
          .join(""),
      ),
    ).toBe(0);
  });

  it("counts the ammunition down as the pistol fires", () => {
    const frames = play("500:5+ 900:5-", 2500);
    const right = (frame: Uint8Array): string =>
      rows(frame)
        .slice(STRIP_TOP)
        .map((line) => line.slice(-10))
        .join("/");
    expect(right(frames.at(-1)!.frame)).not.toBe(right(frames[0]!.frame));
  });
});
