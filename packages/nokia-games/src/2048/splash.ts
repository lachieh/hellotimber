/**
 * 2048's menu animation (plan 28 D2): two `2` tiles meet and merge into a `4`, then the name.
 * Five frames over 2250 ms, built with the SDK when the factory runs.
 */

import type { GameScreen, GameSdk, GameSplash } from "@hellotimber/nokia-games-sdk";
import { drawTile } from "./view";

const TILE_Y = 20;
/** The name in the game digits × 3: 45 px of ink by 15, centred. */
const NAME_X = 20;
const NAME_Y = 16;
const NAME_WIDTH = 45;
const NAME_HEIGHT = 15;
/** The frame around the name stands this far from its ink and is this thick. */
const FRAME_GAP = 4;
const FRAME_WEIGHT = 2;

function tiles(sdk: GameSdk, screen: GameScreen, left: number, right: number): void {
  drawTile(sdk, screen, left, TILE_Y, 2, false);
  drawTile(sdk, screen, right, TILE_Y, 2, false);
}

function name(sdk: GameSdk, screen: GameScreen): void {
  // The digits' ink starts one font column (3 px at this scale) into the first cell.
  sdk.drawNumber(screen, 2048, NAME_X - 3, NAME_Y, { scale: 3 });
}

/** A box around the name with its corners open, as a tile's are. */
function frame(screen: GameScreen): void {
  const x = NAME_X - FRAME_GAP - FRAME_WEIGHT;
  const y = NAME_Y - FRAME_GAP - FRAME_WEIGHT;
  const width = NAME_WIDTH + 2 * (FRAME_GAP + FRAME_WEIGHT);
  const height = NAME_HEIGHT + 2 * (FRAME_GAP + FRAME_WEIGHT);
  screen.fill(x + FRAME_WEIGHT, y, width - 2 * FRAME_WEIGHT, FRAME_WEIGHT);
  screen.fill(x + FRAME_WEIGHT, y + height - FRAME_WEIGHT, width - 2 * FRAME_WEIGHT, FRAME_WEIGHT);
  screen.fill(x, y + FRAME_WEIGHT, FRAME_WEIGHT, height - 2 * FRAME_WEIGHT);
  screen.fill(x + width - FRAME_WEIGHT, y + FRAME_WEIGHT, FRAME_WEIGHT, height - 2 * FRAME_WEIGHT);
}

export function splash2048(sdk: GameSdk): GameSplash {
  const scenes: readonly { readonly ms: number; draw(screen: GameScreen): void }[] = [
    { ms: 250, draw: (screen) => tiles(sdk, screen, 12, 53) },
    { ms: 250, draw: (screen) => tiles(sdk, screen, 22, 43) },
    { ms: 250, draw: (screen) => drawTile(sdk, screen, 32, TILE_Y, 4, true) },
    { ms: 500, draw: (screen) => name(sdk, screen) },
    {
      ms: 1000,
      draw(screen) {
        name(sdk, screen);
        frame(screen);
      },
    },
  ];
  return {
    frames: scenes.map((scene) => {
      const screen = sdk.createScreen();
      scene.draw(screen);
      return sdk.encodeFrame(screen);
    }),
    steps: scenes.map((scene, frame) => ({ frame, ms: scene.ms })),
  };
}
