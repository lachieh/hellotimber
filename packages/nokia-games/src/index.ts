import { sdk, type GameDefinition, type GameFactory } from "@hellotimber/nokia-games-sdk";
import { factory2048 as factory } from "./2048/user";

/** 2048 as a factory over the SDK: the form a user package's script evaluates to. */
export const factory2048: GameFactory = factory;

/** 2048 in process: `localGame(game2048)` runs it, and `game2048.manifest` is its menu data. */
export const game2048: GameDefinition = factory2048(sdk);
