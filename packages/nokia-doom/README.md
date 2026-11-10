# @hellotimber/nokia-doom

The Doom engine, running the shareware episode, as a game for the Nokia 3310 games SDK: a
`nokia-game 1` package holding one freestanding WebAssembly module (Wasm ABI v1). It draws on the
84×48 one-bit LCD and is played with the keypad. The SDK and the phone know nothing about Doom;
a host receives the package as data.

This package is under construction (plan 34). Today the engine starts the chosen map at the
chosen skill, runs on the host's session clock, is played with the whole keypad, sounds its PC
speaker effects on the phone's one voice and ends the session with a score. The dithered LCD and
its HUD are still to come.

## Build

The engine and the WAD are not in this repository. The build fetches them, checks them and
compiles them:

```sh
mise install                                        # node, and zig 0.15.2
mise exec -- vp install
mise exec -- vp run @hellotimber/nokia-doom#build
```

It writes two files, neither of them committed (they hold the WAD):

- `dist/doom.wasm`: the module.
- `dist/doom.nokia-game.json`: the package, `{ format: "nokia-game 1", manifest, wasm }` with the
  module in base64.

What the build fetches into `.cache/`:

- [doomgeneric](https://github.com/ozkl/doomgeneric) at commit
  `e257a09527062bfb986b6e5e0780839b6cbd5b71`, by git, which checks the content against the commit.
- The shareware `doom1.wad`, version 1.9: 4,196,020 bytes, SHA-256
  `1d7d43be501e67d927e415e0b8f3e29c3bf33075e859721816f652a526cac771`. A file with another hash is
  refused (version 1.8 has the same length). If no mirror answers, put the file at
  `.cache/doom1.wad` yourself.

With the cache present the build needs no network, recompiles only the units whose inputs
changed, and gives the same bytes for the same inputs. After editing one file in `platform/` it
takes about a second.

## Use

A host loads the package with the SDK and plays it like any other game:

```ts
import { localGame, parseGamePackage, wasmGame, GAME_DIGITS } from "@hellotimber/nokia-games-sdk";

const pack = parseGamePackage(await (await fetch("doom.nokia-game.json")).text());
const game = localGame(wasmGame(pack.manifest, pack.wasm!));
const session = game.start(
  { mode: "", level: 3, choices: {}, seed: 1, topScore: 0, storage: new Uint8Array(0) },
  { game: GAME_DIGITS },
);
session.keyDown("2", 500); // walk forward
session.advance(session.wake()!); // run the next tic
session.frame(); // 504 bytes: 84×48 bits, row-major, MSB first, 1 = ink
```

`level` is Doom's skill, 1 (I'm too young to die) to 5 (Nightmare!), and `choices.map` is the
map, 0 (E1M1) to 8 (E1M9). The engine runs 35 tics per second of the session time the host passes
and reads no other clock, so a session replays exactly. In a browser, `wasmGame` belongs in the
SDK's sandbox worker.

The game menu is the shell's (the manifest: New game, Level, Map, Top score, Instructions), and
the engine's own title, menus and demos never show. A session ends with `over(score)`, the
monsters killed in the whole run: 2000 ms after the player dies, or when E1M8 is finished and its
text has run (any key ends the text once it has shown for 2000 ms). Finishing any other map runs
Doom's intermission, which fire or use skips, and goes on to the next map. Nothing is saved: every
start is a pistol start.

Sound is the WAD's PC speaker effects as `notes` cues, one voice, no music. A cue cannot hold a
rest, so an effect is sent in parts around its rests of a tic or more, and a shorter rest is
filled by the tone before it.

## Keys

| Key     | Does                         |
| ------- | ---------------------------- |
| `2` `8` | forward, back                |
| `4` `6` | turn left, right             |
| `1` `3` | strafe left, right           |
| `5`     | fire                         |
| `0`     | use (doors, switches)        |
| `#`     | next weapon                  |
| `▲` `▼` | previous weapon, next weapon |
| `*`     | automap                      |

Run is always on. Keys are held as the host reports them, and a tap is held for one tic however
short it was. `7` and `9` do nothing; Navi and C belong to the shell, which suspends the game.

## Working on it

```sh
mise exec -- vp run @hellotimber/nokia-doom#test      # the boot tests need dist/doom.wasm
mise exec -- vp run @hellotimber/nokia-doom#frames --until 5000 --keys "1000:2+ 3000:2-"
mise exec -- vp run @hellotimber/nokia-doom#measure   # start-up and per-tic times
```

`frames` plays one session and writes its frames as PNGs to `.cache/frames/`; its options are at
the top of `scripts/frames.ts`. Keys use the SDK's replay syntax: `400:6` taps 6 at 400 ms,
`2600:8+` holds 8 and `2750:8-` lets it go.

Our code is the platform layer in `platform/`:

| File                 | What it is                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------- |
| `abi.c`              | the exports `update`, `key_down`, `key_up`, `draw`; the tic clock; `DG_*`                           |
| `nokia.h`            | the ABI's imports (`nokia.*`) and return values                                                     |
| `lcd.c`, `lcd.h`     | `lcd_convert`: the 320×200 frame and its palette to the packed LCD frame                            |
| `keys.c`, `keys.h`   | the keypad as engine keys, queued until the next tic                                                |
| `sound.c`, `sound.h` | the engine's sound interface: PC speaker lumps as `nokia.notes` cues                                |
| `debug.c`            | exports for the tests: the player's state, a hit, a massacre, a map's exit, an effect of samples    |
| `libc/`              | the C library the engine needs: memory, strings, printing, a heap, the WAD as the one readable file |

The module also exports `debug_log`, a pointer to the NUL-terminated text the engine last
printed (its start-up lines and, after a trap, its error message), `debug_kills`, the score so
far, and `debug_title`, the title picture as an LCD frame. The build makes the manifest's splash
of that frame and writes it to `src/splash.generated.ts`, which is committed so the manifest
needs no build: after a change to the LCD conversion, build and commit the file.

## The LCD

`lcd_convert` turns the engine's 320×200 frame and its palette into three tones (ink, a
checkerboard, clear) in integer arithmetic: the same frame gives the same bytes everywhere.
`lcd_convert_lines` draws the automap as ink lines. `hud.c` draws health and ammunition over the
bottom corners. `lcd_test.c` exports both conversions and the HUD on memory a test fills. The
constants are at the top of `lcd.c`; to judge a change by eye:

```sh
mise exec -- vp run @hellotimber/nokia-doom#review --keys "100:2+ 2300:2-" --at 500,2000
mise exec -- vp run @hellotimber/nokia-doom#review    # the scenes of docs/plans/assets/34/
```

Each moment gives the LCD at 84×48 and at 6×, and a sheet with the engine's frame in grey beside
it.

## Patches

None. The engine is compiled as fetched: everything goes through doomgeneric's platform functions,
the C library and compiler defines. Two of its files are not compiled, because `platform/` takes
their place: its X11 front end and `i_sound.c`, the sound interface. A change to the engine would
be a `.patch` file in `patches/`, applied by the build in name order and listed here with its
reason.

## Licences

- This package: GPL-2.0-or-later (`LICENSE`).
- The Doom engine and doomgeneric: GPL-2.0-or-later, © id Software and contributors.
- `doom1.wad`: the shareware data of Doom, © id Software, under id's shareware terms and not the
  GPL. The build embeds it unmodified.
