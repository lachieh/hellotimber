# Plan 34 - Doom on the 3310

> **For agentic workers:** execute task-by-task; tick checkboxes; commit per task.
> If this plan contradicts VISION.md, AGENTS.md, or the code, STOP and report.

**Prerequisites:** plan 28 Tasks 2-4 (the SDK: contract, `localGame`, replays, `wasmGame`,
packages). Tasks 1-5 here need nothing else. Task 6 needs plan 28 Tasks 7-12 (the shell, the
sandbox and the demo's Games panel).
**Ground truth:** the Doom engine source (GPL) and the shareware `doom1.wad`. Nothing here is stock
3310 firmware, so there are no captures and no goldens under `packages/nokia-os/goldens/`. The
game's own goldens are SDK replays (plan 28 D11), compared exactly.
**Status:** in progress (2026-11-10).

## Goal

The real Doom engine, running the shareware episode, as a `nokia-game 1` Wasm package (ABI v1)
that plays on the 84×48 1-bit LCD with the 3310 keypad and the one-voice sounder. It is an extra
game like any other: the SDK and the phone learn nothing about Doom.

Decided by Lachlan (2026-11-10): the package is released separately under the GPL, and it uses the
shareware WAD. The SDK's Wasm memory cap and package size limit were removed for it (plan 28 D19).

## Decisions

**D1 - One package, `packages/nokia-doom` (`@hellotimber/nokia-doom`), GPL-2.0-or-later.** It has
its own `LICENSE` and its `package.json` says `"license": "GPL-2.0-or-later"`. No other package's
`src/` or `tests/` imports it, and it imports only `@hellotimber/nokia-games-sdk` (a devDependency:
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
gitignored (they hold the WAD). `vp run @hellotimber/nokia-doom#build` makes them and is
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
  `vp run @hellotimber/nokia-doom#measure`): `update(0)` takes a median of 2.7 ms and at most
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

- Rebuild after a change in `platform/`: `vp run @hellotimber/nokia-doom#build` (about 1 s; a
  changed header recompiles everything, about 7 s). Platform files compile with
  `-Wall -Wextra -Werror`, the engine with `-w`.
- Frames: `vp run @hellotimber/nokia-doom#frames --until 5000 --keys "1000:2+ 3000:2-"` writes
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
  `vp run @hellotimber/nokia-doom#review` (`scripts/review.ts` holds the keys of each scene):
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
  - _One command_ records it again: `mise exec -- vp run @hellotimber/nokia-doom#replay`. It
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
- **D11, final** (Node 22.22.3, Apple M1, `vp run @hellotimber/nokia-doom#measure`, three runs):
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
- **The review scenes are out of date.** `vp run @hellotimber/nokia-doom#review` now writes
  other pictures than the committed ones for every scene but `first-room`: `fight` is a blank
  wall. The committed PNGs match the keys at walking speed, so they were most likely rendered
  before Task 3 was put on top of Task 4, where run is always on. They still show what the
  current conversion draws of those views; only the command is wrong. The scenes' keys in
  `scripts/review.ts` need timing again (the replay's session passes the same places: the
  corridor at 3300 ms, the open door at 5300, the zombiemen from 6300, a hit at about 11 000), then
  the PNGs are rendered again. The README warns not to commit `review`'s output until then.

### Task 6 - On the phone (after plan 28 Tasks 7-12)

- [ ] The nokia-os demo installs `dist/doom.nokia-game.json` by URL. It is too large for
      localStorage (7.7 MB as JSON): the demo fetches it again on each load, or keeps it in
      IndexedDB. Decide when plan 28 Task 12 exists.
- [ ] In the sandbox worker: load inside the 5000 ms load watchdog, play inside the 1000 ms one.
      Measure both in a browser and record them.
- [ ] agent-browser verification on the demo: start from Games, play, pause with C, Continue, die,
      Top score.

### Task 7 - Closeout

- [ ] Status `done` here and in the index; VISION.md mentions Doom among the extra games.
