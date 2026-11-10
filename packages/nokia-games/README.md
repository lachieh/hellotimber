# @hellotimber/nokia-games

First-party games on `@hellotimber/nokia-games-sdk`, with their replay goldens. Plan 28
(`docs/plans/28-game-sdk-and-user-games.md`) is the design; the example user packages are still
to come (its Task 9).

## 2048

```ts
import { GAME_DIGITS, localGame } from "@hellotimber/nokia-games-sdk";
import { game2048 } from "@hellotimber/nokia-games";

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

## Goldens

`goldens/2048/` holds `splash.txt` (the menu animation's frames) and replays (`game-replay 1`,
see the SDK's README). Each `<name>.replay.txt` is recorded from `<name>.input.txt`: a replay's
header, which is the start, the keys and `until`. Four inputs come from a bot
(`scripts/bot-2048.ts`). To add one, save a replay or its header as `<name>.input.txt`.

```sh
mise exec -- vp run @hellotimber/nokia-games#replays   # rewrites goldens/2048/, never by hand
mise exec -- vp run @hellotimber/nokia-games#test
```

The tests fail while a file in `goldens/2048/` differs from what the recorder writes.
