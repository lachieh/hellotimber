/**
 * 2048 on the 84×48 LCD (plan 28, "2048 on the 84×48 LCD"): the HUD, the board and its tiles.
 * The LCD is 1-bit, so a tile's value shows as its numeral and one of two weights: an outline
 * below 128, filled from 128.
 */

import type { GameScreen, GameSdk } from "@heywood.dev/nokia-games-sdk";
import { WIN_EXPONENT, tileValue, type BoardSize, type State2048 } from "./engine";

export const TILE_WIDTH = 19;
export const TILE_HEIGHT = 9;
/** Tiles stand a pixel apart. */
const PITCH_X = TILE_WIDTH + 1;
const PITCH_Y = TILE_HEIGHT + 1;
/** The first tile's corner: the 4×4 board fills x 2..80, y 9..47 and the 3×3 sits centred in it. */
const ORIGIN: Readonly<Record<BoardSize, { readonly x: number; readonly y: number }>> = {
  4: { x: 2, y: 9 },
  3: { x: 12, y: 14 },
};
const RULE_Y = 6;
/** The first value drawn filled. */
const FILLED_FROM = 128;

export interface View2048 {
  readonly state: Pick<State2048, "size" | "cells" | "score">;
  readonly topScore: number;
  /** The win blink's other state: the 2048 tiles are drawn as outlines. */
  readonly winOutline: boolean;
}

/** The top-left pixel of the tile in `column`, `row`. */
export function tileOrigin(size: BoardSize, column: number, row: number): { x: number; y: number } {
  const origin = ORIGIN[size];
  return { x: origin.x + PITCH_X * column, y: origin.y + PITCH_Y * row };
}

/**
 * A tile's numeral in the game digits, centred in the box. The digits are 3 px of ink in 4-px
 * cells; six digits (131072, the most a 4×4 board can hold) stand without the blank columns.
 */
function drawNumeral(
  sdk: GameSdk,
  screen: GameScreen,
  x: number,
  y: number,
  value: number,
  ink: 0 | 1,
): void {
  const digits = String(value);
  const step = digits.length > 5 ? 3 : 4;
  const width = step * (digits.length - 1) + 3;
  const left = x + Math.max(0, Math.floor((TILE_WIDTH - width) / 2));
  for (let i = 0; i < digits.length; i++) {
    // A glyph's ink starts one column into its cell.
    sdk.drawText(screen, sdk.GAME_DIGITS, digits[i]!, left + step * i - 1, y + 2, ink);
  }
}

/** One 19×9 tile with its corner at (x, y): filled with a cleared numeral, or an outline. */
export function drawTile(
  sdk: GameSdk,
  screen: GameScreen,
  x: number,
  y: number,
  value: number,
  filled: boolean,
): void {
  const right = x + TILE_WIDTH - 1;
  const bottom = y + TILE_HEIGHT - 1;
  if (filled) {
    screen.fill(x, y, TILE_WIDTH, TILE_HEIGHT);
    for (const cornerX of [x, right]) {
      screen.set(cornerX, y, 0);
      screen.set(cornerX, bottom, 0);
    }
  } else {
    screen.fill(x, y, TILE_WIDTH, TILE_HEIGHT, 0);
    screen.fill(x + 1, y, TILE_WIDTH - 2, 1);
    screen.fill(x + 1, bottom, TILE_WIDTH - 2, 1);
    screen.fill(x, y + 1, 1, TILE_HEIGHT - 2);
    screen.fill(right, y + 1, 1, TILE_HEIGHT - 2);
  }
  drawNumeral(sdk, screen, x, y, value, filled ? 0 : 1);
}

/** The whole screen: score left and top score right over a rule, then the board. */
export function draw2048(sdk: GameSdk, screen: GameScreen, view: View2048): void {
  const { size, cells, score } = view.state;
  screen.clear();
  sdk.drawNumber(screen, score, 0, 0);
  sdk.drawNumber(screen, view.topScore, screen.width, 0, { align: "right" });
  screen.fill(0, RULE_Y, screen.width, 1);

  for (let index = 0; index < cells.length; index++) {
    const exponent = cells[index]!;
    const { x, y } = tileOrigin(size, index % size, Math.floor(index / size));
    if (exponent === 0) {
      // A dot at the centre, so the grid reads without lines.
      screen.set(x + (TILE_WIDTH - 1) / 2, y + (TILE_HEIGHT - 1) / 2);
      continue;
    }
    const value = tileValue(exponent);
    const blinking = view.winOutline && exponent === WIN_EXPONENT;
    drawTile(sdk, screen, x, y, value, value >= FILLED_FROM && !blinking);
  }
}
