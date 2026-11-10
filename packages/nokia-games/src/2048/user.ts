/**
 * 2048 as a game factory (plan 28 D13): the SDK arrives as the argument, so this source has no
 * runtime import and the same code is the in-process game and, bundled, the user package.
 */

import type { GameFactory } from "@hellotimber/nokia-games-sdk";
import { create2048, manifest2048 } from "./game";
import { splash2048 } from "./splash";

export const factory2048: GameFactory = (sdk) => ({
  manifest: manifest2048(splash2048(sdk)),
  create: (ctx) => create2048(sdk, ctx),
});
