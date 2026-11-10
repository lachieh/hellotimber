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

- [x] `docs/plans/README.md`: row 34. `AGENTS.md`: the layout entry, `nokia-doom ──▶
  nokia-games-sdk` in the dependency directions, the GPL rule of D1, zig approved for this
      package. `packages/nokia-os/tests/package-boundaries.test.ts` reads the package list from
      disk, so it needs no change.

### Task 2 - The engine boots

- [ ] Scaffold the package (AGENTS.md "Creating a new package"); `.gitignore` for `.cache/` and
      `dist/`; zig pinned in `.config/mise.toml`.
- [ ] `scripts/build.ts`: fetch doomgeneric at the pinned commit and the WAD (D2, D3), verify,
      compile with `zig cc -target wasm32-freestanding`, link, write `dist/doom.wasm` and
      `dist/doom.nokia-game.json`. Idempotent; a second run with the cache makes the same bytes.
- [ ] `platform/libc/**` and `platform/abi.c`: the module exports `memory`, `update`, `key_down`,
      `key_up` and `draw` and imports only `nokia.*` functions (`wasmGame` accepts it).
- [ ] `update(0)` starts E1M1 at the chosen skill (D6); the tic clock follows session time.
- [ ] A first `draw`: a plain threshold of the downsampled frame is enough here (Task 3 replaces
      it). The seam is `void lcd_convert(const uint8_t *screen, const uint8_t *palette, uint8_t
  *packed)` in `platform/lcd.c`.
- [ ] `tests/boot.test.ts` (skipped without `dist/`): `wasmGame` accepts the module; under
      `localGame`, a session runs 10 s of session time with no failure, frames change, and two runs
      with the same keys give identical frames.
- [ ] A script that writes a session's frames as PNGs (`scripts/frames.ts`), for Tasks 3 and 4.
- [ ] Record under this task: the WAD's SHA-256, the zig version, the module's size, and the D11
      measurements.

### Task 3 - The LCD (after Task 2)

- [ ] `platform/lcd.c` (D9): palette luminance, tone curve, area average, ordered dither. Tests on
      fixed frames: flat black, flat white, a gradient (monotonic ink density), and a palette
      change.
- [ ] `platform/hud.c`: health and ammunition on a cleared strip.
- [ ] Render E1M1's first room, a corridor, a fight and the automap to PNG at 84×48 and at 4×
      scale; tune the constants; commit the PNGs under `docs/plans/assets/34/` for review.

### Task 4 - Keys, the menu, sound (after Task 2; parallel with Task 3)

Owns `platform/{keys,sound}.c`, `src/index.ts` and the session flow in `platform/abi.c`; does not
touch `platform/{lcd,hud}.c`.

- [ ] `DOOM_MANIFEST` (D7), passing `validateManifest`; splash frames made from the title picture
      through `lcd_convert`.
- [ ] Skill from `nokia.level`, map from `nokia.choice`; keys (D8) with holds.
- [ ] Death and the end of E1M8 end the session with `over(kills)` (D7).
- [ ] Sound (D10): `DP*` lumps to `notes`; tests for the merge and for one-voice replacement.
- [ ] Tests under `localGame`: each key's effect on the player, a death ends the session with a
      score, a different skill and map start where they should.

### Task 5 - Replay golden, budgets, README (after Tasks 3 and 4)

- [ ] Record a replay of about 30 s of E1M1 with `recording()`; commit it if it is small enough to
      review as text, else commit its inputs and a hash of its frames. `checkReplay` passes;
      through `serveGame`/`remoteGameModule` over a Node `MessageChannel` it passes too.
- [ ] Re-measure D11 with the final conversion; record it.
- [ ] `README.md`: build, keys, licences (engine GPL, shareware WAD terms, ours GPL), patches.

### Task 6 - On the phone (after plan 28 Tasks 7-12)

- [ ] The nokia-os demo installs `dist/doom.nokia-game.json` by URL. It is too large for
      localStorage (about 5.6 MB as JSON): the demo fetches it again on each load, or keeps it in
      IndexedDB. Decide when plan 28 Task 12 exists.
- [ ] In the sandbox worker: load inside the 5000 ms load watchdog, play inside the 1000 ms one.
      Measure both in a browser and record them.
- [ ] agent-browser verification on the demo: start from Games, play, pause with C, Continue, die,
      Top score.

### Task 7 - Closeout

- [ ] Status `done` here and in the index; VISION.md mentions Doom among the extra games.
