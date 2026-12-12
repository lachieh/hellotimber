# @heywood.dev/nokia-doom

The Doom engine, running the shareware episode, as a game for the Nokia 3310 games SDK: a
`nokia-game 1` package holding one freestanding WebAssembly module (Wasm ABI v1). It draws on the
84×48 one-bit LCD and is played with the keypad. The SDK and the phone know nothing about Doom;
a host receives the package as data.

The engine starts the chosen map at the chosen skill, runs on the host's session clock and is
played with the whole keypad. Its 320×200 view becomes three tones on the LCD (ink, a
checkerboard, clear) under a HUD of health and ammunition, its PC speaker effects sound on the
phone's one voice, and a session ends with a score. It runs in Node, in the SDK's hosts and on
the phone: installed into the nokia-os demo it is `DOOM` in Menu › Games ("On the phone").

## Build

The engine and the WAD are not in this repository. The build fetches them, checks them and
compiles them:

```sh
mise install                                        # node, and zig 0.15.2
mise exec -- vp install
mise exec -- vp run @heywood.dev/nokia-doom#build
```

It writes two files, neither of them committed (they hold the WAD):

- `dist/doom.wasm`: the module, 4.6 MB, of which the WAD is 4.2 MB.
- `dist/doom.nokia-game.json`: the package, `{ format: "nokia-game 1", manifest, wasm }` with the
  module in base64, 6.2 MB.

What the build fetches into `.cache/`:

- [doomgeneric](https://github.com/ozkl/doomgeneric) at commit
  `e257a09527062bfb986b6e5e0780839b6cbd5b71`, by git, which checks the content against the commit.
- The shareware `doom1.wad`, version 1.9: 4,196,020 bytes, SHA-256
  `1d7d43be501e67d927e415e0b8f3e29c3bf33075e859721816f652a526cac771`. A file with another hash is
  refused (version 1.8 has the same length). If no mirror answers, put the file at
  `.cache/doom1.wad` yourself.

With the cache present the build needs no network, recompiles only the units whose inputs
changed, and gives the same bytes for the same inputs, wherever the checkout is: the module has
no debug sections (`-g0`), which would hold the directory's path, and the sources are compiled
by relative paths. After editing one file in `platform/` it takes about a second.

## On the phone

The nokia-os demo installs the built package by URL and runs it in the game sandbox
(`@heywood.dev/nokia-games-sandbox`): a worker under SES with no network. nokia-os does not depend
on this package; it is handed the file.

```sh
mise exec -- vp run @heywood.dev/nokia-doom#build
mise exec -- vp run @heywood.dev/nokia-os#demo-game packages/nokia-doom/dist/doom.nokia-game.json
mise exec -- vp run @heywood.dev/nokia-os#demo      # http://localhost:5173
```

The second command copies the package to nokia-os's gitignored `demo/public/games/`, which the
demo's server serves as `/games/doom.nokia-game.json`. In the page, under **Install from a URL**,
press **Install from URL** (the field's placeholder is that address). The package is kept in the
page's IndexedDB, so this is needed once. Then tick **Skip boot**, press **Power**, and on the
phone: Navi (Menu), `8` (Games), ▼ to `DOOM`, Navi. After the title, **New game**. Play with the
keyboard's digits (below) or the on-screen keypad; Escape or Enter pauses the game and **Continue**
resumes it at the next key. **Factory settings** in the demo turns the phone's sounds on.

## On the website

The homepage phone lists `DOOM` in Games after 2048 when the checkout has the package: the
website serves `dist/doom.nokia-game.json` as a hashed file and installs it in the same sandbox as
any other game, after the phone has started (plan 34 Task 7). It imports none of this package.
Build it, then build or run the website:

```sh
mise exec -- vp run @heywood.dev/nokia-doom#build
mise exec -- vp run website#dev        # or website#build
```

Without zig, `fetch` downloads the package instead. The package is built once per change to its
inputs, not per checkout: CI publishes it as the GitHub release `nokia-doom-<hash>`, the hash
being of everything its bytes follow from (`scripts/release.ts`), and `fetch` takes the release
of this checkout's hash and checks it with the SDK. The website's `build` script runs it first, so
a deployment needs no zig. It leaves a package already in `dist/` alone.

```sh
node packages/nokia-doom/scripts/release.ts tag      # this checkout's release
mise exec -- vp run @heywood.dev/nokia-doom#fetch
```

## Use

A host loads the package with the SDK and plays it like any other game:

```ts
import { localGame, parseGamePackage, wasmGame, GAME_DIGITS } from "@heywood.dev/nokia-games-sdk";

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
mise exec -- vp run @heywood.dev/nokia-doom#test      # most tests need dist/doom.wasm
mise exec -- vp run @heywood.dev/nokia-doom#frames --until 5000 --keys "1000:2+ 3000:2-"
mise exec -- vp run @heywood.dev/nokia-doom#replay    # record the replay golden again
mise exec -- vp run @heywood.dev/nokia-doom#measure   # load, start-up and per-tic times
```

Without `dist/doom.wasm` the tests that need the module are skipped, each suite saying so, and
the rest (the manifest, the build script's pure parts, the committed replay's form) still run.

`frames` plays one session and writes its frames as PNGs to `.cache/frames/`; its options are at
the top of `scripts/frames.ts`. Keys use the SDK's replay syntax: `400:6` taps 6 at 400 ms,
`2600:8+` holds 8 and `2750:8-` lets it go.

### What to regenerate after a change

Three committed files follow the module. After a change in `platform/`, build, then:

| File                         | Follows                              | Command                                 |
| ---------------------------- | ------------------------------------ | --------------------------------------- |
| `src/splash.generated.ts`    | the LCD conversion                   | `build` rewrites it and says so         |
| `replays/e1m1.replay`        | everything the game draws and sounds | `vp run @heywood.dev/nokia-doom#replay` |
| `docs/plans/assets/34/*.png` | the LCD conversion and the HUD       | `vp run @heywood.dev/nokia-doom#review` |

Read each diff, then commit it. The tests fail while the splash or the replay is not what the
built module gives, and the replay's failure names its command.

### The replay golden

`replays/e1m1.replay` is an SDK replay (`game-replay 1`, 24 KB of text): 30 s of E1M1 at skill 3,
from the first room through the corridor and the computer room's door, with a fight, both
weapons and the automap. It holds the start, the keys, every sound with its notes, the frame
standing at 0, 10, 20 and 30 s, and a hash over every frame drawn (about 800). The session is written
down in `scripts/replay.ts` (`E1M1_REPLAY`), which plays it through the SDK's `recording()`.

`tests/replay.test.ts` holds the built module to it exactly: with `checkReplay`, with extra
calls between the tics, and from the built package through `serveGame` and `remoteGameModule`
over a `MessageChannel`, as a worker would run it. Any change to a frame or a sound fails it, so
a change to the LCD's constants always does: run `replay` and commit the new file. The keys'
times were found by playing; if the player's movement changes, the same keys lead somewhere
else, and the comments in `scripts/replay.ts` say where they were meant to lead.

### Budgets

`measure` prints what a host pays, in Node. On an Apple M1 with Node 22.22: reading the 6.2 MB
package with `parseGamePackage` takes about 95 ms and `wasmGame` under 2 ms (V8 compiles each
function when it first runs), against the 5000 ms a load may take; a session's start takes 3 ms
(9 ms the first time) and a tic with its frame 0.4 ms, against the 1000 ms a reply may take.

### The platform layer

Our code is the platform layer in `platform/`:

| File                 | What it is                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------- |
| `abi.c`              | the exports `update`, `key_down`, `key_up`, `draw`; the tic clock; `DG_*`                           |
| `nokia.h`            | the ABI's imports (`nokia.*`) and return values                                                     |
| `lcd.c`, `lcd.h`     | `lcd_convert`: the 320×200 frame and its palette to the packed LCD frame                            |
| `hud.c`, `hud.h`     | picks the conversion (the view, or the automap as lines) and draws health and ammunition            |
| `lcd_test.c`         | exports for the tests and `review`: both conversions and the HUD on memory a test fills             |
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
mise exec -- vp run @heywood.dev/nokia-doom#review --keys "100:2+ 2300:2-" --at 500,2000
mise exec -- vp run @heywood.dev/nokia-doom#review    # the scenes of docs/plans/assets/34/
```

Each moment gives the LCD at 84×48 and at 6×, and a sheet with the engine's frame in grey beside
it. The first form writes to `.cache/review/`; the second rewrites the review PNGs.

The scenes' keys in `scripts/review.ts` are out of date (plan 34 Task 5, "Found"): they were
timed before run was always on, and all but `first-room` now show other views than their names
say (`fight` is a wall). Until they are timed again, do not commit what the second form writes.

## Patches

None. The engine is compiled as fetched: everything goes through doomgeneric's platform functions,
the C library and compiler defines. Two of its files are not compiled, because `platform/` takes
their place: its X11 front end and `i_sound.c`, the sound interface. A change to the engine would
be a `.patch` file in `patches/`, applied by the build in name order and listed here with its
reason.

## Licences

- **This package** (the platform layer in `platform/`, the scripts and the tests):
  GPL-2.0-or-later, in `LICENSE`. The sound code's table of PC speaker tones follows Chocolate
  Doom's `i_pcsound.c`, which is under the same licence.
- **The Doom engine and doomgeneric**: GPL-2.0-or-later, © id Software and contributors. The
  build fetches them; they are not in this repository.
- **`doom1.wad`**: the data of the shareware episode, © id Software. It is not under the
  GPL and is not free software. It came with id's "Limited Use Software License Agreement",
  which grants the right to use it and leaves distribution to id's consent; the shareware
  package's own text says the episode may be distributed freely, and John Carmack confirmed in
  1999, for Debian, that "the DOOM shareware wad is freely distributable"
  ([the text Debian ships](https://launchpad.net/ubuntu/trusty/+source/doom-wad-shareware/+copyright)).
  None of these permits changing it. The build fetches it, checks its SHA-256 and embeds it byte for
  byte as one data segment of the module; no script here changes it, and neither it nor
  anything built from it (`dist/`, `.cache/`) is ever committed.

`src/splash.generated.ts`, the replay's four frames and the review PNGs are this package's own
84×48 renderings of the game's pictures, not bytes of the WAD.

Publishing a built package hands out the WAD inside a GPL module, in a form id did not supply.
Read id's terms before doing that; this repository does not.

## Browser keyboard

Doom declares its bindings in `DOOM_MANIFEST.keyboard`. Use arrows to walk and turn, Ctrl to fire,
Space to use, comma and period or Alt+Left and Alt+Right to strafe, and Tab for the automap.
Page Up and Page Down cycle weapons. Escape or Backspace pauses, and Enter works the Navi key
(menu select or pause). The phone adapter exposes weapon cycling and regular movement speed.
