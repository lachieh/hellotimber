# @heywood.dev/nokia-games

First-party games on `@heywood.dev/nokia-games-sdk`, with their replay goldens, and two example
user packages. Plan 28 (`docs/plans/28-game-sdk-and-user-games.md`) is the design.

## 2048

```ts
import { GAME_DIGITS, localGame } from "@heywood.dev/nokia-games-sdk";
import { game2048 } from "@heywood.dev/nokia-games";

game2048.manifest; // plain data: the name, the splash frames and the game menu

const session = localGame(game2048).start(
  {
    mode: "",
    level: 1,
    choices: { board: 0 },
    seed: 44530,
    topScore: 0,
    storage: new Uint8Array(0),
  },
  { game: GAME_DIGITS },
);
session.keyDown("6", 400); // slide right; the new tile spawns at the wake 100 ms later
session.keyUp("6", 450);
session.advance(500);
session.frame(); // the 84×48 screen, packed
```

- `game2048` is the in-process `GameDefinition`; a host gives it to `localGame`, or to whatever
  takes definitions.
- `factory2048` is the same game as a `GameFactory`: `factory2048(sdk)` builds the definition from
  the SDK it is given. `src/2048/**` has no runtime import of a package, so that source is also
  the user package's script.

Keys: 2 or ▲ up, 8 or ▼ down, 4 left, 6 right. The `board` choice is 0 for 4×4 and 1 for 3×3.
The game sleeps between moves. It asks for a wake 100 ms after a move (the spawn), every 200 ms
while the first 2048 tile blinks, and 2000 ms after the spawn that leaves no move, when it calls
`over(score)`.

## 2048 on the 84×48 LCD

The rules are the standard game's. A 1-bit LCD has no colour, so a tile's value shows as its
numeral and one of two weights:

- The HUD is the score from the left edge and the top score at the right, in the SDK's game
  digits, over a full-width rule. The top score rises with the score once passed.
- A tile is a 19×9 box. The 4×4 board fills the screen below the rule; the 3×3 board (the `Board`
  choice) uses the same tiles, centred. An empty cell is one dot.
- Tiles up to 64 are outlines with the numeral in ink. Tiles from 128 are filled with the numeral
  cleared. Five digits fit a tile exactly.
- A merge sounds `eat`. The first 2048 tile plays three notes and blinks between filled and
  outline for 2 s; play goes on. When no move is left the game sounds `crash`, vibrates, lets
  the board stand for 2 s and calls `over(score)`.
- The menu animation is five frames: two `2` tiles approach, merge into a `4`, then `2048` large
  and framed.

## Goldens

`goldens/2048/` holds `splash.txt` (the menu animation's frames) and replays (`game-replay 1`,
see the SDK's README). Each `<name>.replay.txt` is recorded from `<name>.input.txt`: a replay's
header, which is the start, the keys and `until`.

| Input                                   | Where it comes from                                                                                                          |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `bot-*`, `fast-keys`, `fireworks-ready` | a greedy corner bot (`scripts/bot-2048.ts`); the recorder writes these inputs too                                            |
| `win`                                   | a bot that knows the seeded spawns and looks five moves ahead (`scripts/win-2048.ts`): the 2048 tile and the whole win blink |
| `demo`                                  | a session played in the nokia-os demo and copied with its Copy replay button                                                 |

To add one, save a replay or its header as `<name>.input.txt`: the demo's **Copy replay** gives
the last session of 2048 in that form.

```sh
mise exec -- vp run @heywood.dev/nokia-games#replays     # rewrites goldens/2048/, never by hand
mise exec -- vp run @heywood.dev/nokia-games#win-input   # searches again for win.input.txt (3 s)
mise exec -- vp run @heywood.dev/nokia-games#test
```

The tests fail while a file in `goldens/2048/` differs from what the recorder writes.

## Example user packages

`examples/` holds two `nokia-game 1` packages, the files a user installs:

- `2048.nokia-game.json`: 2048 as a script. `src/2048/user.ts` and the files it imports are
  bundled into one script with no import, whose value is `factory2048`. It is the same code as
  `game2048`, so it passes every replay in `goldens/2048/`.
- `dot.nokia-game.json`: Dot, a small game written in WebAssembly text (`examples/dot/dot.wat`)
  for the SDK's Wasm ABI v1. Keys 2, 4, 6 and 8 move a dot to a blinking target, and the game
  lasts 30 seconds. Its menu animation is the art of `examples/dot/splash.txt`.

```ts
import { localGame, parseGamePackage, wasmGame } from "@heywood.dev/nokia-games-sdk";
import { EXAMPLE_PACKAGES, dotWasm } from "@heywood.dev/nokia-games";

EXAMPLE_PACKAGES["2048"]; // the data of examples/2048.nokia-game.json
EXAMPLE_PACKAGES.dot; // the data of examples/dot.nokia-game.json

const dot = parseGamePackage(EXAMPLE_PACKAGES.dot); // { format, manifest, wasm: Uint8Array }
localGame(wasmGame(dot.manifest, dotWasm)); // Dot in process; dotWasm is the same bytes
```

A host runs a user package in a sandbox (`@heywood.dev/nokia-games-sandbox`). In a test, a script
package is evaluated directly: `(0, eval)(pkg.js)` is the factory, and `factory(sdk)` the
definition.

```sh
mise exec -- vp run @heywood.dev/nokia-games#export-packages
```

That one command writes both packages, `src/generated/dot.ts` (`dotWasm`) and Dot's replay
`goldens/dot/bot.replay.txt`, which is recorded from a bot (`scripts/bot-dot.ts`). Run it after
changing `src/2048/**` or `examples/dot/**`; after a change to 2048, run `replays` too. The tests
fail while a generated file differs from what the script writes. `src/index.ts` reads the
generated files, so the package loads only while they exist: restore them from git if they are
lost.

2048's manifest maps arrow keys to 2, 4, 6 and 8 during play. The numeric keypad also maps by
position, with its top row (7, 8, 9) corresponding to the phone's top row (1, 2, 3).
