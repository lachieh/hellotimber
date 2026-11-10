// Screens as text for the 2048 tests: `#` ink, `.` paper, one string per row.

import { GameScreen, unpackFrame } from "@hellotimber/nokia-games-sdk";

export const WIDTH = 84;
export const HEIGHT = 48;

/** The rows of a screen, a packed frame or a part of either. */
export function rowsOf(
  source: GameScreen | Uint8Array,
  x = 0,
  y = 0,
  width = WIDTH - x,
  height = HEIGHT - y,
): string[] {
  const pixels = source instanceof GameScreen ? source.pixels : unpackFrame(source);
  const rows: string[] = [];
  for (let row = y; row < y + height; row++) {
    let text = "";
    for (let column = x; column < x + width; column++) {
      text += pixels[row * WIDTH + column] === 1 ? "#" : ".";
    }
    rows.push(text);
  }
  return rows;
}

/** A blank 84×48 grid to compose an expected screen on. */
export function blank(): string[] {
  return Array.from({ length: HEIGHT }, () => ".".repeat(WIDTH));
}

/** `grid` with `art` written at (x, y); the art's `#` and `.` both replace what was there. */
export function place(grid: readonly string[], art: readonly string[], x: number, y: number) {
  return grid.map((row, index) => {
    const line = art[index - y];
    return line === undefined ? row : row.slice(0, x) + line + row.slice(x + line.length);
  });
}
