# Plan 34 - Doom on the 3310

> **For agentic workers:** execute task-by-task; tick checkboxes; commit per task.
> If this plan contradicts VISION.md, AGENTS.md, or the code, STOP and report.

**Prerequisites:** plan 28 Tasks 2-4 (the SDK: contract, `localGame`, replays, `wasmGame`,
packages). Tasks 1-5 here need nothing else. Task 6 needs plan 28 Tasks 7-12 (the shell, the
sandbox and the demo's Games panel).
**Ground truth:** the Doom engine source (GPL) and the shareware `doom1.wad`. Nothing here is stock
3310 firmware, so there are no captures and no goldens under `packages/nokia-os/goldens/`. The
game's own goldens are SDK replays (plan 28 D11), compared exactly.
**Status:** done (2026-12-07).

## Goal

The real Doom engine, running the shareware episode, as a `nokia-game 1` Wasm package (ABI v1)
that plays on the 84×48 1-bit LCD with the 3310 keypad and the one-voice sounder. It is an extra
game like any other: the SDK and the phone learn nothing about Doom.

Decided by Lachlan (2026-11-10): the package is released separately under the GPL, and it uses the
shareware WAD. The SDK's Wasm memory cap and package size limit were removed for it (plan 28 D19).

## Decisions

**D1 - One package, `packages/nokia-doom` (`@heywood.dev/nokia-doom`), GPL-2.0-or-later.** It has
its own `LICENSE` and its `package.json` says `"license": "GPL-2.0-or-later"`. No other package's
`src/` or `tests/` imports it, and it imports only `@heywood.dev/nokia-games-sdk` (a devDependency:
the build script and the tests use `wasmGame`, `localGame`, replays and the manifest check). A host
receives Doom as package data at run time, never as an import. This keeps the GPL inside the
package and makes the later move to its own repository a directory move.

**D2 - The engine is doomgeneric, fetched, not vendored.** `https://github.com/ozkl/doomgeneric`
at commit `e257a09527062bfb986b6e5e0780839b6cbd5b71`, fetched by the build script into the
gitignored `packages/nokia-doom/.cache/`. Our code is the platform layer in `platform/`. Prefer
the platform seam (`DG_*`, the libc shim, compiler defines) over changing upstream. Where upstream
must change, the change is a file in `patches/` that the build script applies, with one line in
the README saying why. If the pinned commit cannot be made to work, pin another and record it here.

**D3 - The shareware WAD is fetched, verified and embedded unmodified.** `doom1.wad` version 1.9,
4,196,020 bytes. The build script downloads it into `.cache/`, refuses it unless its SHA-256
matches the value pinned in the script, and links it into the module as a data segment
byte for byte. It is never committed. Task 2 confirms the size and hash against two independent
sources and records the SHA-256 here.

**D4 - The toolchain is zig, through mise.** `zig cc -target wasm32-freestanding` compiles and
links; zig is added to `.config/mise.toml` at a pinned version. No Emscripten and no WASI: ABI v1
allows no imports but the `nokia.*` functions, so the module is freestanding and the C library is
a small shim in `platform/libc/` (memory, strings, formatted printing, a bump or free-list
allocator, and a read-only `FILE` over the embedded WAD). Writes (config, savegames) fail quietly.

**D5 - Built files are not committed.** `dist/doom.wasm` and `dist/doom.nokia-game.json` are
gitignored (they hold the WAD). `vp run @heywood.dev/nokia-doom#build` makes them and is
idempotent: with the cache present it needs no network. Tests that need the module are skipped
with a stated reason when `dist/doom.wasm` is absent, so `vp run -r test` passes on a machine
without zig or a network. Everything that does not need the module (the manifest, the build
script's pure parts) is tested always.

**D6 - A session is one run of the engine.** Each session is a new Wasm instance. `update(0)`
initialises the engine and starts the chosen map directly, with no title screen and none of
Doom's own menus (`-warp 1 <map> -skill <level> -nomusic`, or the same through the engine's
functions). The engine's clock is the session time the host passes: tic `n` is due at
`ceil(n * 1000 / 35)` ms, each call runs the tics that are due, and `update` returns the delay to
the next tic. Nothing reads a wall clock, so a session replays exactly.

**D7 - The game menu is the shell's.** Manifest: `id: "doom"`, `name: "DOOM"`, and the menu
`New game`, `Level` (Doom's five skills; `level: { max: 5, initial: 3 }`), a `choice` `Map`
(E1M1-E1M9), `Top score`, `Instructions` (the keys). `suspend: true`, so Navi and C pause the game
and the shell adds Continue; session time stops while suspended (plan 28 D4). `storageBytes: 0`
in this plan: every start is a pistol start. The session ends with `over(score)` when the player
dies (after the death view has been shown for 2000 ms) or finishes E1M8; the score is the monsters
killed in the run. Intermission and finale screens run as the engine draws them, and any key skips
them as in Doom.

**D8 - Keys.** `2`/`8` forward and back, `4`/`6` turn, `1`/`3` strafe, `5` fire, `0` use,
`#` next weapon, `*` automap, ▲/▼ previous and next weapon. Run is always on. Keys are held: the
engine sees key-down and key-up as the host reports them. Task 4 may change this table after
playing; the Instructions pages and the README follow it.

**D9 - The LCD.** The engine renders 320×200 with the view at full size and no status bar. The
platform converts each frame to the packed 504-byte frame in C: luminance through the current
palette (so damage and pickup flashes show), a tone curve, an area average down to 84×48, then a
4×4 ordered dither. Ordered, not error-diffused: it does not shimmer between frames. A HUD of
health and ammunition is drawn over the bottom rows in small digits on a cleared strip. The
conversion is a pure function of the 320×200 frame and the palette, so it is tested on fixed
frames. Its constants are tuned by eye on rendered PNGs (Task 3); the reviewer is Lachlan.

**D10 - Sound.** The WAD's PC speaker effects (the `DP*` lumps: one tone index per 1/140 s) become
`notes` cues, with equal consecutive tones merged into one note. One voice: a new effect replaces
the one playing. No music. Notes shorter than the sounder can render are merged with their
neighbours here, not in the kit.

**D11 - Budgets.** Measured in Node on the built module and recorded here: the time of `update(0)`
(engine initialisation) and of a tic with its frame. Both must stay under the play watchdog
(1000 ms per reply, plan 28 D19) with room for a slower machine: target under 250 ms for
initialisation and under 10 ms for a tic. If initialisation cannot meet it, split it across wakes
behind a loading frame.

## Files

```
packages/nokia-doom/
  package.json        license GPL-2.0-or-later; scripts: build, test
  LICENSE             the GPL
  README.md           what it is, how to build, the keys, licences, the patches list
  vite.config.ts, tsconfig.json
  scripts/build.ts    fetch + verify (doomgeneric, WAD), compile, link, write dist/
  platform/           our C: abi.c (the four exports), lcd.c, hud.c, sound.c, keys.c, libc/**
  patches/            upstream changes, if any
  src/index.ts        DOOM_MANIFEST and the path helpers the tests use
  tests/              manifest (always); boot, lcd, keys, sound, replay (need dist/)
  .cache/, dist/      gitignored
```

## Tasks

### Task 1 - Docs and boundaries

- [x] `docs/plans/README.md`: row 34. `AGENTS.md`: the layout entry, the dependency direction
      `nokia-doom ──▶ nokia-games-sdk`, the GPL rule of D1, zig approved for this
      package. `packages/nokia-os/tests/package-boundaries.test.ts` reads the package list from
      disk, so it needs no change.

### Task 2 - The engine boots

- [x] Scaffold the package (AGENTS.md "Creating a new package"); `.gitignore` for `.cache/` and
      `dist/`; zig pinned in `.config/mise.toml`.
- [x] `scripts/build.ts`: fetch doomgeneric at the pinned commit and the WAD (D2, D3), verify,
      compile with `zig cc -target wasm32-freestanding`, link, write `dist/doom.wasm` and
      `dist/doom.nokia-game.json`. Idempotent; a second run with the cache makes the same bytes.
- [x] `platform/libc/**` and `platform/abi.c`: the module exports `memory`, `update`, `key_down`,
      `key_up` and `draw` and imports only `nokia.*` functions (`wasmGame` accepts it).
- [x] `update(0)` starts E1M1 at the chosen skill (D6); the tic clock follows session time.
- [x] A first `draw`: a plain threshold of the downsampled frame is enough here (Task 3 replaces
      it). The seam is `lcd_convert(screen, palette, packed)` in `platform/lcd.c`, declared in
      `platform/lcd.h`.
- [x] `tests/boot.test.ts` (skipped without `dist/`): `wasmGame` accepts the module; under
      `localGame`, a session runs 10 s of session time with no failure, frames change, and two runs
      with the same keys give identical frames.
- [x] A script that writes a session's frames as PNGs (`scripts/frames.ts`), for Tasks 3 and 4.
- [x] Record under this task: the WAD's SHA-256, the zig version, the module's size, and the D11
      measurements.

**Recorded (2026-11-10).**

- **WAD.** `doom1.wad` 1.9: 4,196,020 bytes, SHA-256
  `1d7d43be501e67d927e415e0b8f3e29c3bf33075e859721816f652a526cac771` (SHA-1
  `5b2e249b9c5133ec987b3ea77596381dc0d6bc1d`, MD5 `f0cefca49926d00903cf57551d901abe`). The
  SHA-256 is the one Wad Archive, the Dwasm README and SourceForge's x68000-doom page list for
  the 1.9 shareware IWAD; the Doom Wiki lists the same SHA-1 and MD5. The length alone proves
  nothing: shareware 1.8 has the same 4,196,020 bytes (SHA-1
  `c6612ac5a8ac2e2a1d707f9b2869af820efb7c50`), and one mirror serves it under this name. The
  build tries `github.com/Akbar30Bill/DOOM_wads` and then SourceForge `x68000-doom`; both gave
  the pinned file.
- **Toolchain.** zig 0.15.2 (clang 20), pinned in `.config/mise.toml` and checked by the build.
  Flags: `-O2 -std=gnu23 -mbulk-memory`, the engine with `-DCMAP256` at 320×200.
- **Module.** `dist/doom.wasm` is 5,755,662 bytes (the WAD is 4,196,020 of them), SHA-256
  `97731be65042ee40ffdaa96ac0ff125c129110f938413b09a3fdac304062155a`: the same from an empty
  cache and from a warm one. `dist/doom.nokia-game.json` is 7,675,169 bytes, not the 5.6 MB
  Task 6 expects. The instance's memory is 12,255,232 bytes after `update(0)` and the same after
  ten minutes of play: the engine's 6 MiB zone is allocated once.
- **D11** (Node 22.22.3, Apple M1, through `wasmGame` and `localGame`;
  `vp run @heywood.dev/nokia-doom#measure`): `update(0)` takes a median of 2.7 ms and at most
  13 ms (the first start, when V8 compiles the functions) over 20 starts. A tic with its frame
  takes a median of 0.16 ms, a 99th percentile of 0.4 ms and at most 1.6 ms over 60 s of play.
  Both are far inside the targets, so initialisation is not split across wakes.
- **A clean build** fetches both inputs and compiles 87 units in about 7 s; a warm one links in
  about 1 s.

**How it is built.** No patch was needed (`patches/` is empty).

- The clock: the engine runs in its own `singletics` mode, one tic per `TryRunTics`, and
  `abi.c` runs the tics that are due at the session ms it is given. `DG_GetTicksMs` returns that
  ms. Starting the engine counts as tic 0, so `update(0)` returns 29.
- The frame: `-DCMAP256` makes doomgeneric hand over the 320×200 palette-indexed frame as it is.
  `abi.c` keeps the palette as 256 r, g, b triples (gamma applied) and calls `lcd_convert` in
  `draw`, once per frame the engine drew.
- The start: `-iwad doom1.wad -warp 1 <map> -skill <n> -nomusic`, with `screenblocks` 11 (full
  view, no status bar). The skill is `nokia.level`, the map `nokia.choice(0) + 1` (map 1 while
  the manifest has no choice).
- The WAD is a C23 `#embed` in `platform/libc/wad.c`; `fopen` answers that one path.

**Deviations.**

- **No screen wipes.** The engine's melt loops on its clock inside one call, and the clock
  cannot move during a call. `abi.c` sets `wipegamestate = gamestate` before each draw, so a
  screen replaces the last at once. For the same reason the draw doomgeneric makes while it
  starts is suppressed (`nodrawers`) and `abi.c` draws the first frame.
- **Sound is compiled out for now**: upstream leaves `FEATURE_SOUND` undefined, so `i_sound.c`
  has no sound module. Task 4 decides how the `DP*` lumps reach `nokia.notes` (D10).
- **Tasks, not scripts.** `build`, `frames` and `measure` are tasks in the package's
  `vite.config.ts` with `cache: false`, as nokia-os does for `regenerate`: the root config caches
  `vp run`, and a replayed build writes nothing. `package.json` keeps `test`.
- **More files than the Files section lists:** `platform/nokia.h` (the ABI's imports),
  `platform/{lcd,keys}.h`, `scripts/session.ts` (plays a session and collects its frames; the
  tests and `frames.ts` share it), `scripts/png.ts` (a PNG encoder over `node:zlib`, no new
  dependency), `scripts/sdk.ts` (the SDK for a Node script) and `scripts/measure.ts` (D11).
- **Beyond the task, kept small:** `platform/keys.c` already maps the keys the engine binds by
  default (`2` `8` `4` `6` `1` `3` `5` `0` `*`), so the boot tests can move the player; Task 4
  owns the table and adds `#`, ▲ and ▼. The module exports `debug_log`, the text the engine
  last printed, which the skill test reads.
- The manifest is the least that is valid: New game and Level, a blank splash. Task 4 owns it.
- `-mbulk-memory`: the module uses `memory.copy` and `memory.fill` (every current browser, and
  Node 22).

**For Tasks 3 and 4.**

- Rebuild after a change in `platform/`: `vp run @heywood.dev/nokia-doom#build` (about 1 s; a
  changed header recompiles everything, about 7 s). Platform files compile with
  `-Wall -Wextra -Werror`, the engine with `-w`.
- Frames: `vp run @heywood.dev/nokia-doom#frames --until 5000 --keys "1000:2+ 3000:2-"` writes
  PNGs to `.cache/frames/` (`--every 0` for every distinct frame, `--scale`, `--level`, `--out`).
  Pass the options without a `--` before them.
- In tests, `playSession(game, start, parseKeys(keys), until, fonts)` from `scripts/session.ts`
  returns each distinct frame with its ms.
- A new export is `NOKIA_EXPORT(name)` on a function in `abi.c`; name the C function `abi_…`,
  because the engine has globals called `key_up` and `key_down`. Task 3's tests on fixed frames
  need an export that runs `lcd_convert` on memory the test fills.
- The heads-up messages (`showMessages`) are still drawn over the view; Task 3 decides.

### Task 3 - The LCD (after Task 2)

- [x] `platform/lcd.c` (D9): palette luminance, tone curve, area average, ordered dither. Tests on
      fixed frames: flat black, flat white, a gradient (monotonic ink density), and a palette
      change.
- [x] `platform/hud.c`: health and ammunition on a cleared strip.
- [x] Render E1M1's first room, a corridor, a fight and the automap to PNG at 84×48 and at 4×
      scale; tune the constants; commit the PNGs under `docs/plans/assets/34/` for review.

**Recorded (2026-11-10).**

- **The view** was already at full size with no status bar (`screenblocks` 11 from Task 2): the
  weapon reaches the bottom row. Nothing is cropped.
- **The conversion** (`lcd_convert`, all integer, a pure function of the frame and the palette):
  1. Tone per palette colour: luminance `(77 r + 150 g + 29 b) >> 8`, plus 6/16 of the distance
     between the colour's strongest and weakest channels (`COLOUR_LIFT`: monsters, blood and
     barrels are coloured, most walls are grey), through a curve that is half the value and half
     its square root (`TONE_ROOT` 8).
  2. An exact area average of 320×200 to 84×48, kept to 12 bits.
  3. A limited equalisation of the frame's histogram: no level counts more than 2× its even
     share (`EQUAL_LIMIT`), and the result is half the equalised value, half the original
     (`EQUAL_SHARE` 8). Black stays black and white stays white.
  4. Smoothing: each pixel is the mean of its 3×3 neighbours within 300/4080 of it
     (`SMOOTH_RANGE`), which removes a texture's grain and keeps edges.
  5. Local contrast: each pixel is pushed from the mean of its 11×11 surroundings by 1× the
     difference (`WIDE_RADIUS` 5, `WIDE_PUSH` 16) and from its 3×3 by 1.5× (`NARROW_RADIUS` 1,
     `NARROW_PUSH` 24).
  6. Three tones: ink below 4/16 of the range, clear from 10/16, a checkerboard between
     (`INK_BELOW`, `CLEAR_FROM`).
- **The automap** has its own conversion, `lcd_convert_lines`: an LCD pixel is ink where any
  source pixel under it has a tone of 48 or more (`LINE_FROM`), so the engine's one-pixel lines
  stay whole, as ink on a clear ground. `hud_frame` in `hud.c` picks the conversion from the
  engine's state and draws the HUD; `abi.c` calls it in place of `lcd_convert`.
- **The HUD**: 3×5 digits, health behind a cross at the bottom left and the ready weapon's
  ammunition at the bottom right (none for the fist and the chainsaw), each on a cleared patch
  seven rows high. Nothing outside a level.
- **The engine's text messages are off** (`showMessages = 0` in `abi.c`): at this scale they
  are a smudge over the top of the view.
- **A tic with its frame** now takes a median of 0.37 ms, a 99th percentile of 0.42 ms and at
  most 1.2 ms over 60 s (`measure`, Node 22, Apple M1); it was 0.16 ms with the threshold.
  `dist/doom.wasm` is 5,788,143 bytes.
- **Review PNGs** in `docs/plans/assets/34/`, written by
  `vp run @heywood.dev/nokia-doom#review` (`scripts/review.ts` holds the keys of each scene):
  `first-room`, `corridor`, `doorway`, `fight-far`, `fight`, `hurt` (the damage flash) and
  `automap`, each as `<name>.png` (84×48), `<name>-6x.png` and `<name>-sheet.png` (the engine's
  frame in grey, Task 2's threshold of it, the LCD). `first-room-threshold*.png` is the before
  of `first-room*.png`.

**Tried and rejected.**

- The 4×4 Bayer matrix with its seventeen levels, and the same matrix cut to five levels: at
  84×48 the patterns are as large as a monster, and wall and floor textures came out as noise.
  Three tones lose shading and keep shapes.
- Stretching the levels between the frame's 3 % and 97 % points: dark rooms stayed mostly ink.
  Equalising without a limit, or with a limit of 4: dark rooms turned to grey mush and a close
  monster to a white blob.
- A 3×3 median before the smoothing, and two smoothing passes at a range of 500: flat and
  clean, but a zombieman lost his head and his gun.
- A colour lift of 12/16 and more: the computer room's brown and green panels became noise.
- Local contrast from the wide surroundings alone (radius 4 to 7): shapes without outlines.

**Deviations.**

- **Three tones, not a 4×4 dither** (D9): step 6 is an ordered dither with a 2×2 matrix. It is
  as steady between frames as D9 asks.
- **Steps D9 does not list:** the colour lift, the equalisation, the smoothing and the local
  contrast. The equalisation depends on the whole frame, so a view's tones shift a little as the
  view changes; a view that stands still gives the same frame (tested in a session).
- **The HUD is two patches, not a strip** (D9): a strip seven rows high would cover most of the weapon.
  Over the automap it is the whole strip, in place of the engine's status bar.
- **The automap's bottom rows are not shown:** the engine draws the automap in the top 168
  rows with the level's name over rows 160 to 167 and its status bar under them. The LCD shows
  rows 0 to 159; the name would be two rows of smudge. This is the one place the frame is cut.
- **`abi.c`** (Task 4's file) changed in three places: `#include "hud.h"`, the declaration and
  setting of `showMessages`, and `hud_frame(…)` in place of `lcd_convert(…)` in `abi_draw`.
- **More files:** `platform/hud.h`; `platform/lcd_test.c`, the exports the tests and the review
  script use (`lcd_test_screen`, `lcd_test_palette`, `lcd_test_convert`,
  `lcd_test_convert_lines`, `lcd_test_hud`, `lcd_test_grab`); `scripts/review.ts` and its
  `review` task in `vite.config.ts`.

**What still reads badly** (for Lachlan's review).

- A monster more than about 250 map units away is five to eight LCD pixels tall and reads as a
  mark, not a figure (`fight-far`). Close up it is a figure with a gun (`fight`).
- The weapon is a light blob at the bottom centre; a floor's highlights can merge with it.
- Ceilings with lamp grids and floors with strong tiles are busy.
- The automap's player arrow is a few pixels and looks like the walls. The map's scale is the
  engine's default; the zoom keys are not bound (Task 4's table).
- For Task 4: a key tapped inside one tic (`9200:0`, down and up at the same ms) reaches the
  engine as down then up before `G_BuildTiccmd` reads it, and does nothing. The review scenes
  hold keys for 200 ms.

### Task 4 - Keys, the menu, sound (after Task 2; parallel with Task 3)

Owns `platform/{keys,sound}.c`, `src/index.ts` and the session flow in `platform/abi.c`; does not
touch `platform/{lcd,hud}.c`.

- [x] `DOOM_MANIFEST` (D7), passing `validateManifest`; splash frames made from the title picture
      through `lcd_convert`.
- [x] Skill from `nokia.level`, map from `nokia.choice`; keys (D8) with holds.
- [x] Death and the end of E1M8 end the session with `over(kills)` (D7).
- [x] Sound (D10): `DP*` lumps to `notes`; tests for the merge and for one-voice replacement.
- [x] Tests under `localGame`: each key's effect on the player, a death ends the session with a
      score, a different skill and map start where they should.

**Recorded (2026-11-10).**

- **Splash.** One frame, the engine's `TITLEPIC` through `lcd_convert`, shown for 3000 ms. The
  module exports `debug_title`; the build calls it and writes `src/splash.generated.ts`, which is
  committed (our own 504-byte rendering, none of the WAD's bytes), so the manifest and its tests
  need no build. Regenerating is the build itself: it rewrites the file when the conversion gives
  other frames and says so. `tests/boot.test.ts` fails while the committed frame is not what the
  built module draws. **After Task 3 merges: build once and commit the file.**
- **Instructions.** Six pages of plain words, each wrapping to one screen (two or three lines)
  in the thin face. No `\n`: the contract says it breaks a line, but nokia-kit's `wrapTextPages`
  at this commit does not break at it, so the pages do not depend on it.
- **Keys.** D8's table as written. `#` and ▼ are the engine's next-weapon key, ▲ its
  previous-weapon key (bound to Page Down and Page Up, which Doom uses for nothing); run is the
  engine's always-run. A tap is held for one tic: the engine acts on the keys that are down after
  it has read a tic's events, so a key-down and key-up in the same tic (the replay syntax's
  `400:5`) did nothing. `keys.c` now keeps such a key-up for the next tic. `7` and `9` are unbound.
- **The session's end.** `abi.c` looks at the game after each tic. A dead player: keys are locked,
  the automap closes, a reborn is undone (use held at the death would restart the map), and
  `over(kills)` follows 70 tics (2000 ms) after the tic the death was seen in. E1M8: the engine's
  finale text runs; `over(kills)` when it is done (about 45 s; the art screen after it would wait
  for the engine's menu) or at any key-down once the text has shown for 2000 ms. Kills are summed
  over maps: the engine's count restarts when a map loads. The intermission is Doom's: it waits
  for fire or use (`5`, `0`), not for any key.
- **Sound.** `platform/sound.c` is the engine's sound interface; the engine's `i_sound.c` is left
  out of the build (no patch). Tone index to Hz is the PC timer's 1 193 181 Hz over DMX's divisors
  (the table of Chocolate Doom's `i_pcsound.c`, GPL), in whole Hz. A note's ms is the difference
  of its ends rounded to the ms, so an effect's notes add up to its length (a sample is 7 or 8 ms).
  - _Short notes._ The sounder has no minimum: the `notes` cue takes any whole ms from 1, the
    sequencer changes its output at any ms, and the website's audio schedules each change on the
    audio clock. The shortest note here is one sample, 7 ms, so no note is merged for being short;
    only equal consecutive tones are.
  - _Rests._ A `notes` cue has no rest (hz and ms are positive), and 28 of the 55 effects have
    one. An effect is cut at each rest of a tic (4 samples) or more (10 effects have one), and
    the part after it is its own cue, sent in the tic it is due: a part due between two tics goes
    with the next one, without the samples already past, so the effect ends on time. A rest
    shorter than a tic cannot be a gap between two cues, so the tone before it is held through it
    (the effect is not shortened). 20 effects have such rests (the player's pain alternates tone
    and rest sample by sample); they lose that rasp. Keeping it needs a rest in the SDK's `notes`
    (hz 0), which is not this plan's to add.
  - _One voice._ One cue at most per `update`: of the effects the engine starts in a tic, the last
    has the voice, and a cue replaces the one playing in the host. Volume and stereo are ignored.
    The host cannot stop a cue, so an effect the engine stops plays out what was sent.
  - As in DOS Doom on the PC speaker, six effects are never played: the monsters' idle sounds,
    two pain sounds and the idling chainsaw (`posact`, `bgact`, `dmact`, `dmpain`, `popain`,
    `sawidl`).
- **Debug exports** for the tests (`platform/debug.c`): `debug_state`, `debug_arm`, `debug_hurt`,
  `debug_massacre`, `debug_exit`, `debug_scratch`, `debug_sound`; in `abi.c`, `debug_kills` and
  `debug_title`. The tests reach them beside a `localGame` session (`tests/support/doom.ts`).
- **Budget.** A tic with its frame: median 0.16 ms, 99th percentile 0.26 ms, at most 1.0 ms.
  The module is 5,777,919 bytes.

**For Task 5.**

- The module now imports `nokia.level`, `nokia.choice`, `nokia.notes` and `nokia.over`: an
  instance made by hand needs all four.
- A replay's start needs `choices: { map: 0 }` or none (E1M1), and its taps work as written
  (`400:5` fires). Firing gives one `sound` effect per shot; a replay holds them.
- `over` comes 2000 ms after a death, so a replay that dies ends there and `wake()` is null.
- `scripts/frames.ts` has no `--map` option yet; `playSession` takes any `GameStart`.

### Task 5 - Replay golden, budgets, README (after Tasks 3 and 4)

- [x] Record a replay of about 30 s of E1M1 with `recording()`; commit it if it is small enough to
      review as text, else commit its inputs and a hash of its frames. `checkReplay` passes;
      through `serveGame`/`remoteGameModule` over a Node `MessageChannel` it passes too.
- [x] Re-measure D11 with the final conversion; record it.
- [x] Make the build independent of the checkout's path: the same sources built in two worktrees
      gave modules of 5,755,662 and 5,755,645 bytes (2026-11-10), most likely from `__FILE__`
      paths. Two checkouts at different paths must give the same bytes.
- [x] `README.md`: build, keys, licences (engine GPL, shareware WAD terms, ours GPL), patches.

**Recorded (2026-11-10).**

- **The golden** is `packages/nokia-doom/replays/e1m1.replay`, the whole `game-replay 1` text:
  23,767 bytes. A replay holds only its checkpoint frames (0, 10, 20 and 30 s here) and a hash
  over every frame drawn, so it is small enough to read and to diff; nothing else is committed.
  It has 52 key events, 37 sounds and no `over`.
  - _The session_ is `E1M1_REPLAY` in `scripts/replay.ts`, E1M1 at skill 3 for 30 000 ms: out of
    the first room into the corridor, a right turn, the computer room's door opened with use,
    three seconds of fire at the two zombiemen on the platform (one dies), a look around while
    the other shoots (health 100 to 97, later 88 and 73: the damage flash), a walk, a sidestep
    and a step back, the fist and a punch, the pistol again and two taps of fire, a turn, two
    seconds of fire into a wall, the automap with a turn under it, and use on nothing. Holds,
    taps (`17200:5`), `#`, `up`, `down` and `*` are all in it.
  - _One command_ records it again: `mise exec -- vp run @heywood.dev/nokia-doom#replay`. It
    plays the session through `recording(localGame(wasmGame(…)))`, takes `lastReplay()`, adds
    the note and writes the file, or says the file is already what the module does.
  - _The test_, `tests/replay.test.ts`: `checkReplay`; `checkReplay` with `advanceMs: 17`; the
    text `recording()` gives is the committed text; a replay at another skill fails; and
    `checkRemoteReplay` on a `remoteGameModule` whose worker side is `serveGame` over a Node
    `MessageChannel`, loading `dist/doom.nokia-game.json` as text through `parseGamePackage` and
    `wasmGame`, with the real watchdogs. A failure prints the SDK's report (the effect, or the
    frame's differing rows) and then says to run the command. Two tests need no module: the
    committed file is canonical and is the script's start, keys, end and note.
  - A wake and a key at the same ms run wake first, as a replay plays them. Played key first, the
    same keys kill both zombiemen and the player is never hit: 34 of the 52 key events fall on a
    tic's ms (a tic falls on every multiple of 200 ms).
- **The path dependence** was DWARF, not `__FILE__`. `zig cc` writes debug information unless
  told not to, and each unit's `DW_AT_comp_dir` is the absolute path of the directory the
  compiler ran in, so a module's length followed its checkout's path. The
  module carried 1,188,562 bytes of `.debug_*` sections that no host reads. The fix is `-g0` in
  the compile flags (`scripts/build.ts`). `__FILE__` was already relative, because the sources
  are given to the compiler by relative paths (`.cache/doomgeneric/doomgeneric/w_wad.c` is in
  the module, through `Z_ChangeTag`). The `name` section stays, so a trap's stack has names.
  - _Proof:_ a copy of the package at `/tmp/t5-other/some/longer/path/elsewhere/doom-copy`
    with an empty `.cache/` (it fetched the engine and the WAD again) and this worktree both
    give `dist/doom.wasm` of 4,621,829 bytes, SHA-256
    `41a1476d56890d78ac193addb488f007e6d3c4bd0faae067e40a7065ff7d30f8`, and
    `dist/doom.nokia-game.json` of 6,163,832 bytes, SHA-256
    `ed1a578e8b5adab04e8d6800e75110e26274581b49febad1d9b79b747329f165` (`cmp` on both).
  - _Guard:_ `tests/boot.test.ts` fails if the module has a `.debug_*` section or holds the
    package directory's path.
  - The code and data sections are byte for byte as long as before (255,056 and 4,352,926
    bytes): only the debug sections went, and 15 bytes of `producers`. The module is 4,621,829 bytes, down from 5,810,431,
    and the package 6,163,832, down from 7,748,636. Task 6's "7.7 MB as JSON" is now 6.2 MB.
- **D11, final** (Node 22.22.3, Apple M1, `vp run @heywood.dev/nokia-doom#measure`, three runs):
  - `update(0)`: median 2.7 ms, at most 9.0 ms (the first start) over 20 starts. Target 250 ms.
  - A tic with its frame: median 0.37 ms, 99th percentile 0.42 ms, at most 1.1 ms over 60 s
    (2100 tics). Target 10 ms.
  - `parseGamePackage` on the 6,163,832-byte JSON text: 99 to 102 ms the first time, median 90 to
    93 ms over 9 runs (`JSON.parse` and the base64).
  - `wasmGame` (validating the manifest and `new WebAssembly.Module` on 4.6 MB): under 2 ms.
    V8 compiles a function when it first runs, so compiling is paid in the first start (the
    9 ms above) and the first tics, not here. Another engine may compile everything at once.
  - So a load is about 100 ms in Node against the 5000 ms load watchdog. The remote test's whole
    run (a load of the package over the channel and all 30 s of the replay, call by call) takes
    about 0.6 s.

**Deviations.**

- **More files:** `scripts/replay.ts` and its `replay` task in `vite.config.ts`;
  `replays/e1m1.replay`; `tests/replay.test.ts`. `scripts/measure.ts` now also times
  `parseGamePackage` and `wasmGame`, and reads the module from the package.
- `scripts/frames.ts` still has no `--map` option; the replay did not need one.
- The README states the WAD's terms from id's "Limited Use Software License Agreement" as
  Debian ships it with John Carmack's 1999 note. It also says that a published package would
  hand out the WAD inside a GPL module, in a form id did not supply: that is a question for the
  separate release (D1), not answered here.

**Found, not fixed** (neither is Task 5's to change).

- **A hit while the automap shows blacks out the map.** `lcd_convert_lines` inks an LCD pixel
  where a source pixel's tone is 48 or more (`LINE_FROM`). The damage palette tints the
  automap's black ground red, the colour lift raises its tone past 48, and the whole map is ink
  until the flash fades: 3276 of 3444 pixels from 26 943 ms to 27 372 ms of the replay. A pickup's
  flash probably does the same.
  **Fixed (2026-11-10):** the threshold is now measured above the ground's tone (palette entry 0)
  and scaled to the palette's span, so a tinted palette draws the same lines. `tests/lcd.test.ts`
  has the case, and the golden was regenerated (only its frame hash changed). The flash itself no
  longer shows on the automap.
- **The review scenes are out of date.** `vp run @heywood.dev/nokia-doom#review` now writes
  other pictures than the committed ones for every scene but `first-room`: `fight` is a blank
  wall. The committed PNGs match the keys at walking speed, so they were most likely rendered
  before Task 3 was put on top of Task 4, where run is always on. They still show what the
  current conversion draws of those views; only the command is wrong. The scenes' keys in
  `scripts/review.ts` need timing again (the replay's session passes the same places: the
  corridor at 3300 ms, the open door at 5300, the zombiemen from 6300, a hit at about 11 000), then
  the PNGs are rendered again. The README warns not to commit `review`'s output until then.

### Task 6 - On the phone (after plan 28 Tasks 7-12)

- [x] The nokia-os demo installs `dist/doom.nokia-game.json` by URL. It is too large for
      localStorage (6.2 MB as JSON): the demo keeps it in IndexedDB (decided below).
- [x] In the sandbox worker: load inside the 5000 ms load watchdog, play inside the 1000 ms one.
      Measure both in a browser and record them.
- [x] agent-browser verification on the demo: start from Games, play, pause with C, Continue, die,
      Top score.

**Recorded (2026-11-10).** Plan 28 Task 12's Games panel did not exist; this task built the parts
of it that Doom needs (plan 28, the note under Task 12).

**To play it** (`packages/nokia-doom/README.md`, "On the phone"):

```sh
mise install && mise exec -- vp install
mise exec -- vp run @heywood.dev/nokia-doom#build
mise exec -- vp run @heywood.dev/nokia-os#demo-game packages/nokia-doom/dist/doom.nokia-game.json
mise exec -- vp run @heywood.dev/nokia-os#demo      # http://localhost:5173
```

In the page: **Install from URL** (the field's placeholder is `/games/doom.nokia-game.json`),
once; tick **Skip boot**; **Power**; then Navi, `8`, ▼ four times to `DOOM`, Navi, and after the
title **New game**. Keys as D8, on the keyboard's digits or the on-screen keypad; Escape (C) or
Enter (Navi) pauses.

**Decisions.**

- **Persistence is IndexedDB, for every package.** Database `nokia-os-demo`, store `games`, one
  record per game id holding the package's JSON text, its source and when it was installed
  (`packages/nokia-os/demo/games-store.ts`). Fetching again at each load was rejected: it works
  only for a URL that still answers and not at all for a file, so the demo would need two
  mechanisms. localStorage is not used for small packages either: one store, one code path. The
  phone's EEPROM stays in localStorage, so Erase EEPROM leaves the games installed. A package the
  browser will not keep stays for the page's life and the list says `not saved`.
- **The file reaches the page as a copy the demo serves.** `vp run
@heywood.dev/nokia-os#demo-game <file>…` (`packages/nokia-os/scripts/demo-game.ts`) copies any
  `nokia-game 1` package into `packages/nokia-os/demo/public/games/`, which Vite serves as
  `/games/<file>` and the root `.gitignore` excludes (the copy holds the WAD). The script takes
  paths and knows no game; nokia-os neither imports nor depends on nokia-doom, and
  `packages/nokia-os/tests/package-boundaries.test.ts` now fails if any package but nokia-doom
  imports it or lists it as a dependency.

**Measured** (agent-browser 0.34.0, headless Chromium 152, Apple M1, the demo under `vp dev`; all
through the real shell and the real sandbox: an `<iframe sandbox>`, a worker per session, SES
`lockdown()`, the 4,621,927-byte module):

| What                                                                     | n    | min  | median | max |
| ------------------------------------------------------------------------ | ---- | ---- | ------ | --- |
| fetch of the 6,163,964-character package from the dev server, ms         | 4    | 8    | 9      | 11  |
| install: parse, and one load in a worker (load watchdog 5000 ms), ms     | 5    | 110  | 110    | 122 |
| the same with the sandbox's self-test before it (a page's first install) | 1    |      | 150    |     |
| restore at page load: IndexedDB read, self-test, load, ms                | 5    | 552  | 562    | 659 |
| session start: `start()` to the reply with the first frame, ms           | 9    | 41   | 46     | 62  |
| a reply while playing (play watchdog 1000 ms), one 30 s session, ms      | 1125 | 0.3  | 2.2    | 8.2 |
| key-down to the next frame the phone was given, taps while standing, ms  | 36   | 16.3 | 18.9   | 37  |

- A session start is a new worker, the lockdown, a structured clone of the module, its compile
  and `update(0)`: 46 ms, a hundredth of the load watchdog. The 99th percentile of a reply is
  6.5 ms, and the worst seen in any session 9.4 ms.
- **Lazy compiling is not a risk in V8.** The first five replies of a session took 2.4, 1.4, 1.3,
  1.6 and 1.9 ms: the functions a tic first calls compile inside those. Firefox and Safari
  compile differently and are not measured.
- **Key to frame.** A key is sent at once and acts in the engine's next tic (up to 29 ms later),
  which the shell runs at the next animation frame; its reply arrives about 2 ms later and is
  shown at the frame after that. So a key's effect is on the LCD 17 to 62 ms after the key. The
  table's row is the next frame of any kind (monsters were moving); seven taps in a still room
  measured 31 to 48 ms. One sample of 139 ms came straight after a screenshot stalled the page.
  The one animation frame between a reply's arrival and its display is the shell's (a session's
  results lag by the round trip, plan 28 D8) and is not chased.
- **Sound** (Factory settings; checked in the demo's sound log, not by ear): a shot is a `notes`
  cue on the buzzer, 26 tones over 193 ms, starting 150 ms after the key (the pistol fires on
  its fifth tic, as in Doom). The shell cues `stop` at the session's end; `over` comes 2000 ms
  after the death (D7), longer than any effect the death starts, so nothing should be cut short
  (not checked in the log). With Keypad tones on, every key pressed in the game also beeps
  (900 Hz, 145 ms), as on any screen: the SDK gives a game no way to ask for a silent key.
- **Workers** (counted over CDP under the sandbox's frame): none at the game menu, one while
  playing, one while suspended (the session and its engine wait there), still one after New game
  over a suspended game, none after the game is over, after power-off, and after the demo
  restarts the phone (the panel disposes the old phone's sessions).
- **Holds.** A key held on the keyboard or with the pointer on the on-screen keypad reaches the
  engine as one key-down and one key-up: 41 frames changed in a second of `2` held, none in the
  second after it was released. The keyboard holds several keys at once, the pointer one.

**The run** (screenshots in `docs/plans/assets/34/phone/`: the demo's LCD canvas at 6×, and page
chrome):

1. `01-games-menu`: Menu › Games lists `DOOM` at 8-5, after Pairs II; Settings is 8-6.
2. `02-splash`: Select plays the title for 3 s (any key skips it). `03-game-menu`: New game,
   Level, Map, Top score, Instructions.
3. `04-new-game`, `05-walk` (`2` held), `06-turn` (`6` held), `07-fire` (`5` held: ammunition 49).
4. `08-paused-continue`: C suspends and `Continue` heads the menu; nothing is sent to the worker
   while it stands (the reply count stood for 3 s). `09-continued`: Continue shows the frame the
   game stopped at until a key, then plays on.
5. `10-level-5`: Level 5 (Nightmare). `11-fight`: the computer room, health 46. `12-death-view`:
   health 0, the view on the floor for 2 s.
6. `13-top-score-fireworks`: the first death scored 4 and beat the top score: fireworks, then
   `TOP SCORE: 4` (read in the status line; not captured as a picture). `14-game-over-your-score`:
   a second death, `Game over!` / `Your score:` / `4`. `15-top-score`: the game's Top score page.
7. `16-games-panel-page`: the panel after the sandbox self-test (`fetch`, `WebSocket`,
   `importScripts`, `Worker` and `XMLHttpRequest` all `blocked`). `17-phone-page`: the page
   during play.

The package also installed from a file (the file input), survived a reload (restored from
IndexedDB) and was removed with Remove; a URL that does not answer with a package and a file
holding only a format and an empty manifest were refused with the SDK's message.

**Bugs found and fixed** (none in nokia-doom, the sandbox, the shell or the SDK: Doom ran in the
sandbox as built).

- **A game left in a hidden tab ended in `Game error`.** The demo's clock was
  `performance.now()`, so a tab that had been hidden gave the phone all the missed time in one
  tick, and the session one `advance` to play it through. Doom takes 13 to 16 ms for each second
  it catches up: clock jumps of 10, 30 and 60 s gave replies of 163, 481 and 800 ms, and 120 s
  hit the 1000 ms watchdog. The demo's clock (`demo/main.ts`) now moves 1 s at most per
  animation frame, so the phone stands still while the page does: after jumps of 2 and of 10
  minutes the game played on (the reply after the 2-minute jump took 14 ms). Another host must do the same or suspend its games when it stops
  ticking: neither the shell nor the SDK bounds what one `advance` may ask for (see "Still
  open").
- **The demo froze on a late sound.** With a new or suspended `AudioContext` (`currentTime` 0),
  a sound event stamped before a late frame was scheduled at a negative time; WebAudio throws,
  the throw left the animation loop, and the phone stopped for good (first seen as a splash that
  never ended). `demo/panels/sound.ts` now plays such an event at once.
- **A key held while the window lost focus stayed down** (no `keyup` arrives): the player kept
  walking. `demo/main.ts` releases the keyboard's keys on `blur`.

**Deviations.**

- The copy task and the panel are nokia-os's, not this package's: nokia-doom gains only its
  README section.
- The panel shows the last sandboxed session's timings and puts them on
  `window.nokiaGameTiming`, which is how the table above was read.
- The score counts every monster that dies, as the engine's single-player count does: a run with
  no shot fired scored 4 on Nightmare (monsters kill each other, and barrels kill them).

**Unverified.**

- Sound by ear: the cues were read in the demo's log; headless Chromium plays nothing.
- Firefox and Safari: agent-browser drives Chromium only. Their Wasm compilers are eager, so the
  5000 ms load watchdog and a session's first replies are the numbers to measure there; the
  sandbox's self-test fails closed where a browser does not report the policy's blocks (plan 28).
- A person's hands: every key here was a synthetic keyboard or pointer event. Key rollover on a
  real keyboard and touch on the keypad are not tried.
- A really hidden tab: the clock jump was made by moving `performance.now()` in the page.
- Maps other than E1M1, the intermission and the finale on the phone (Task 4's tests cover them
  under `localGame`).

**Still open** (for Lachlan).

- Whether the shell should bound a session's catch-up itself (session time standing while the
  host's clock skips more than a second or so), so that every host is safe, or whether it stays
  each host's rule as now. It changes plan 28 D4's "session time is the kernel time played".
- Keypad tones in a game: with them on, holding `2` to walk beeps once and each tap of `5`
  beeps before the shot. A manifest flag for silent keys would be an SDK change.
- The pause is the shell's menu: after Continue the frame stands until a key, and that key is
  delivered to the game (tried with `4`: the view turned), so resuming with `5` should fire.

**Decided (2026-12-07)**, each as recommended:

- **The catch-up bound is the shell's.** nokia-os's shell moves a session's time at most
  `SESSION_STEP_MAX_MS` (1000 ms) in one tick (plan 28, "On the website"), so every host is safe
  and the gap is not played, as while suspended. At 13 to 16 ms per second caught up, Doom's
  worst reply after a stall is about 16 ms, against the 1000 ms watchdog. The demo's own 1 s
  bound per animation frame stays: it also keeps the phone's other clocks still.
- **Keypad tones sound on game keys.** The real firmware beeps for every key of Snake II's play
  (`sound/game/snake-keys`, `docs/specs/stock/extra-games.md`), and an extra game follows it. No
  manifest flag: a player who minds turns Keypad tones off. Reverse with an SDK manifest flag for
  silent keys, which no stock game has.
- **The key that resumes reaches the game.** Snake II's rule (plan 23 C8, plan 28 open question
  4): the frame stands until a key, and that key plays. Resuming with `5` fires. Checked again on
  the website (Task 7): after Continue the LCD was the same 1.5 s later, and `4` turned the view.

### Task 7 - Closeout

- [x] Status `done` here and in the index; VISION.md mentions Doom among the extra games.
- [x] The three questions Task 6 left open, decided (above, under Task 6).
- [x] Doom on the website, through the list of package URLs 2048 uses (added 2026-12-07).

**Recorded (2026-12-07).**

**The build in a fresh checkout.** The 85 tests skipped in the 2048 thread were skipped only
because `dist/` was empty. `mise install` (zig 0.15.2) and `vp run @heywood.dev/nokia-doom#build`
fetched doomgeneric at the pinned commit and the WAD (from the first mirror), checked both and
compiled 90 units in 15.9 s. The module is 4,621,927 bytes, the package 6,163,964, and the
committed splash and replay needed no change. Then `vp run @heywood.dev/nokia-doom#test`: 108
passed, none skipped. (This record first said CI has no zig. It has: `jdx/mise-action`
installs every tool of `.config/mise.toml`. But `ci.yml` ran on pushes to `master`, which this
repository does not have, so it had never run; it now runs on `main`.)

**Startup: games join the running phone.** The phone took games only when it was created, so the
site waited up to 4 s for every package and dropped a slower one. Doom's 6.2 MB would have held the
phone back or been dropped. Now:

- `Phone.replaceMenu(menu)` (phone-core): a menu may replace the phone's if every path of the
  current one is still in it. The phone stays where it is: a level keeps its selected and top
  entries, the carousel its slot, a running application its session. Otherwise it throws and
  nothing changes.
- `StockPhone.addGames(games)` (nokia-os, the smallest contract change): appends extra games to
  Games, with the checks `StockPhoneConfig.games` makes. It rebuilds the Games slot alone and swaps
  it in, so a game in play plays on. A firmware with a Games level now always has the games shell
  and the `sdk-games` record, so a phone created without games can take them later.
- The website creates the phone without games. Once it runs, at the page's next idle moment
  (`requestIdleCallback`, 2 s at most), `loadSiteGames` fetches and installs every package at once
  and adds each in list order as soon as it and the ones before it have loaded or failed. The
  phone's own checks replace the site's, and `SITE_GAMES_WAIT_MS` is gone. A big package delays
  only the games listed after it, and Doom is last.

**Serving.** The website imports no Doom code and does not depend on the package (D1). A build
plugin, `website/src/features/phone/build/local-games.ts`, serves
`packages/nokia-doom/dist/doom.nokia-game.json` as a hashed asset (`?url`) when it has been built,
and leaves it out with a build warning when it has not, so the site builds without zig. Decided:

- **One file, as built.** The package is served as the SDK reads it. Compression closes most of
  base64's cost: 6.16 MB raw, 2.45 MB gzip, 2.03 MB brotli, against 1.91 MB for the bare module
  gzipped. A smaller form (a binary package, or the module beside its manifest) would change the
  SDK's package format for one game; it stays a plan 28 follow-up.
- **Cached for good.** The name holds the content's hash, and the response is
  `cache-control: public, max-age=31536000, immutable` (Nitro's static assets), so a visitor
  downloads it once. Vercel compresses JSON at its edge; the local Nitro server does not (it sent
  6,164,264 bytes in the measurements below).
- **The WAD's terms.** id's licence for the shareware episode lets anyone copy it to give to
  others, free of charge and unmodified, and John Carmack confirmed in 1999 that "the DOOM
  shareware wad is freely distributable"
  ([the text Debian ships](https://launchpad.net/ubuntu/trusty/+source/doom-wad-shareware/+copyright)).
  The site gives it away free, its bytes unchanged inside the module (D3, checked by SHA-256 at
  build), with the licence notes in the package's README. The remaining question is the README's:
  the WAD travels inside a GPL module, in a form id did not supply. It stands for the separate
  release (D1) and does not stop the site.
- **Built once, in CI; downloaded by the deployment.** Vercel builds the site from Git without
  zig. The package needs no build per deployment: it is one wasm32 module whose bytes follow only
  from its inputs (build.ts and its pins of zig, the engine and the WAD; `platform/`; `src/`; the
  SDK), as the D11 record shows. So `scripts/release.ts` names those inputs by a hash, and CI's
  `doom-package` job, on a pull request from this repository or a push to `main`, builds and tests
  the package when no release `nokia-doom-<hash>` holds it yet, checks the committed splash is the
  build's, and publishes it there (not marked latest; the notes link the commit's source, the GPL
  terms and the WAD's). The website's `build` script first runs `nokia-doom#fetch`, which
  downloads the release of the checkout it builds and checks it with the SDK and against this
  checkout's manifest. A package already in `dist/` (a local build) wins. A missing release or a
  failed check is a warning, and the site builds without Doom. Rejected: building with zig in
  Vercel's build (the toolchain, the engine and the WAD fetched from their hosts on every
  deployment), and deploying from CI with `vercel deploy --prebuilt` (a token in CI and a second
  way to deploy). Because pull requests publish, the release exists before a merge deploys; a
  merge whose Doom inputs differ from its branch's (both changed them) deploys without Doom until
  the push's job publishes and the site is deployed again.

**Measured** (agent-browser 0.34.0, headless Chromium, Apple M1, the production build served by
its Nitro server on localhost, a fresh browser each load, so the cache is empty):

| What                                                           | n   | min  | median | max  |
| -------------------------------------------------------------- | --- | ---- | ------ | ---- |
| navigation to the first LCD text, Doom in the list, ms         | 10  | 1646 | 1683   | 1854 |
| the same, a build without Doom's package, ms                   | 10  | 1667 | 1690   | 1890 |
| navigation to Doom's package downloaded (6.16 MB, no gzip), ms | 15  | 1229 | 1708   | 1865 |

The first text is the boot's `Switching on`; it does not wait for any game. Doom's install (parse
and a load in the sandbox worker) was 110 ms in Task 6. On a slower connection, the 2.0 to 2.5 MB
take what they take, and the boot animation hides most of it: only a visitor who reaches Games
first sees DOOM join the list.

**Played on the production build** (agent-browser with its own session, keys as events on the
page, the LCD read through the `[role=status]` mirror and cropped from 3× screenshots):

1. `/snake`, C: Games lists `Snake II`, `2048`, `DOOM` (Menu 7).
2. DOOM: the title, then its menu; New game: E1M1 with `+100` and `50`.
3. `2` held with a strafe, `6`: the view moved and turned. `5` held 1.5 s: ammunition 50 to 46.
4. C: `Continue` heads the menu. Continue: the frame stood (two captures 1.5 s apart, equal).
   `4`: the game resumed and the view turned.
5. Level 5 (OK keeps the suspended game), New game, the replay's route into the computer room
   with fire: health 7, then death; `Game over: TOP SCORE: 1`, and the menu back on New game
   without Continue.
6. 2048: New game and six moves: score 20, tiles merged.

No console warning in any load.

**Deviations.**

- phone-core gained `Phone.replaceMenu`, which plan 34 did not foresee. It is generic (a menu
  that gains entries) and the smallest seam that lets nokia-os rebuild one level.
- The Snake page's copy (`website/src/content/snake.ts`) names 2048 and Doom, and its guide gives
  Doom's keys beside Snake II's.

**Known gaps.**

- The release path is untested on GitHub and Vercel: nothing is pushed, so no release exists, and
  the first `doom-package` run publishes the first. That Vercel's build runs the `build` script
  (and so `fetch`) is assumed; the project's settings were not readable here. Compression at
  Vercel's edge is not measured.
- Every first visit to the homepage downloads Doom's 2 MB (brotli) in the background, played or
  not. Fetching it only when Games opens needs the manifest before the module: a package format
  change (plan 28).
- Firefox, Safari and phones: unmeasured, as in Task 6.
- A game joining while its level is on screen is covered by tests (phone-core, nokia-os); in the
  browser runs Doom had joined before Games opened.
