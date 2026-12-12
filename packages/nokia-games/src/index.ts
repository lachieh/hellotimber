import { sdk, type GameDefinition, type GameFactory } from "@heywood.dev/nokia-games-sdk";
import package2048 from "../examples/2048.nokia-game.json" with { type: "json" };
import packageDot from "../examples/dot.nokia-game.json" with { type: "json" };
import { factory2048 as factory } from "./2048/user";

/** 2048 as a factory over the SDK: the form a user package's script evaluates to. */
export const factory2048: GameFactory = factory;

/** 2048 in process: `localGame(game2048)` runs it, and `game2048.manifest` is its menu data. */
export const game2048: GameDefinition = factory2048(sdk);

/** Dot, the Wasm example game (ABI v1): the module's bytes, for `wasmGame`. */
export { dotWasm } from "./generated/dot";

/**
 * The example user packages as `nokia-game 1` data, for `parseGamePackage` or a host's install:
 * 2048 as a script and Dot as a Wasm module (the files of `examples/`).
 */
export const EXAMPLE_PACKAGES: { readonly "2048": unknown; readonly dot: unknown } = {
  "2048": package2048,
  dot: packageDot,
};
