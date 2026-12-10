# @hellotimber/nokia-games-sdk

What a game for the 84×48 phone and its hosts share: the game contract, the screen, drawing
helpers, the game digits, the seeded generator, the host limits, manifest validation, in-process
sessions, replay goldens, game packages, the Wasm ABI and the worker protocol a sandbox speaks. No
runtime dependencies, and nothing from the DOM or Node: it runs in a page, a worker, Node and an
SES compartment. Plan 28 (`docs/plans/28-game-sdk-and-user-games.md`) is the design.

## A game

A game is a manifest (plain data, so a host can build its menu before any game code runs) and a
`create` function. The instance has no fixed tick: every call returns when it next needs waking.

```ts
import { sdk, type GameDefinition } from "@hellotimber/nokia-games-sdk";

const splash = sdk.createScreen();
sdk.drawNumber(splash, 2048, 66, 16, { scale: 3, align: "right" });

export const counter: GameDefinition = {
  manifest: {
    sdk: 1,
    id: "counter",
    name: "Counter",
    splash: { frames: [sdk.encodeFrame(splash)], steps: [{ frame: 0, ms: 2500 }] },
    menu: [{ kind: "play", slug: "new-game", label: "New game" }, { kind: "top-score" }],
  },
  create(ctx) {
    let count = 0;
    return {
      // Called at session time 0, then at each time asked for: here, once a second.
      update(nowMs) {
        if (nowMs >= 30_000) ctx.over(count);
        return 1000;
      },
      // A key counts; returning nothing keeps the pending wake.
      keyDown(key) {
        if (key === "5") count++;
      },
      draw(screen) {
        screen.clear();
        sdk.drawNumber(screen, count, 84, 0, { align: "right" });
      },
    };
  },
};
```

A user game is the same thing as a `GameFactory`: a function that takes `sdk` as its argument and
returns the definition, so its source needs no imports.

## The contract: wakes, not ticks

The only time a game sees is the session time: whole milliseconds since New game on the phone's
clock, standing still while the game is suspended. The game never reads a wall clock, and its
only randomness is `ctx.random()`, seeded by the host. A replay of the start and the keys
therefore reproduces every call.

- `update(nowMs)` runs at session time 0 and then at each time the game asked for. It returns the
  delay to its next wake in ms, or `null` to sleep until a key. `nowMs` is always exactly the time
  requested, whatever the host's frame rate.
- `keyDown(key, nowMs)` and `keyUp(key, nowMs)` deliver the game keys (`0`-`9`, `*`, `#`, `up`,
  `down`). A returned delay or `null` replaces the pending wake; returning nothing keeps it. A
  wake due at the same ms as a key runs first. Holds and auto-repeat are the game's to build.
- `draw(screen)` follows every call.
- `ctx.sound("eat" | "crash" | { notes })`, `ctx.vibrate(ms)`, `ctx.save(bytes)` and
  `ctx.over(score?)` are the game's effects. `ctx.start` holds the level, mode, choices, top
  score and saved bytes it was started with, and `ctx.fonts` the host's fonts.

Navi and C are the host's (suspend or quit), and the game never sees them. A game that sleeps
costs the host nothing: an idle board makes no calls.

## The pieces

- `GameScreen`: 84×48 pixels of 0/1. `get`, `set`, `fill`, `invert` and `blit` clip to the screen;
  `pack()` gives the 504-byte frame (row-major, MSB first, 1 = ink) and `unpackFrame` reverses it.
- `drawText(screen, font, text, x, y, ink?)` and `textWidth(font, text)` work over any `GameFont`
  (rows of `#`/`.`; a row's length is the glyph's advance). They paint only the ink, return the
  width, and throw on a glyph the font lacks, naming it.
- `drawNumber(screen, value, x, y, { font, scale, gap, align, ink })` draws an integer in
  `GAME_DIGITS`, Snake II's 4×5 HUD numerals. `align: "right"` makes `x` the exclusive right edge.
- `encodeFrame(screen)` is the base64 of the packed frame, the form of a manifest's splash
  frames. `encodeBase64` and `decodeBase64` are the codec on its own.
- `createRandom(seed)` is mulberry32, a uint32 per call; `mixSeed(a, b)` derives one seed from
  two numbers.
- `validateManifest(value)` checks an untrusted manifest's structure and returns a frozen copy,
  or throws naming the field (`Invalid game manifest: menu[2].initial: expected …`). It refuses
  unknown fields. Whether the labels can be drawn in the host's fonts is the host's check.

## Running a game

`localGame(definition)` validates the manifest and returns a `GameModule`. Each `start` is one
`GameSession`, driven synchronously with the host's session time in whole, non-decreasing ms:

```ts
import { GAME_DIGITS, localGame } from "@hellotimber/nokia-games-sdk";
import { counter } from "./counter";

const session = localGame(counter).start(
  { mode: "", level: 1, choices: {}, seed: 44530, topScore: 0, storage: new Uint8Array(0) },
  { game: GAME_DIGITS },
);
session.keyDown("5", 420); // runs every wake due by 420 ms first, each at its own time
session.keyUp("5", 500);
session.advance(3000); // runs the wakes at 1000, 2000 and 3000 ms
session.frame(); // the newest packed frame; a new array only when the pixels changed
session.drain(); // the effects since the last drain, each with the ms of its call
session.wake(); // 4000: the next wake, or null while the game sleeps
```

`update` runs at exactly the times the game asked for, however coarsely the host advances. A
delay below `MIN_WAKE_MS` is raised to it and a fraction rounds up. A key goes down once and its
release is delivered only if its key-down was. After `ctx.over()` the session ignores every call.

`session.failure` is set once the game is dead, and starts with the reason: `game: …` (it threw),
`wake: …` (a delay that is negative, not finite or not a number), `effect: …` (a malformed ctx
call), `limit: …` (more than 64 effects or 8192 notes in one call) or `clock` (the session reached
`MAX_SESSION_MS`). A time that decreases, or a key that is not a `GameKey`, is the host's bug and
throws.

## Replays

A replay (`game-replay 1`) holds a session's start and its keys, and what the game must then do:
every effect with its ms, the frame standing at 0, every 10 000 ms, at each vibrate or over and at
the end, and a hash over every distinct frame with the ms it was drawn at. Replays are exact.

```ts
import {
  checkReplay,
  parseReplay,
  recordReplay,
  serializeReplay,
} from "@hellotimber/nokia-games-sdk";

const replay = recordReplay(module, start, "400:6 900:2 2600:8+ 2750:8-", 30_000, { note: "…" });
const text = serializeReplay(replay); // commit this as a golden

const mismatch = checkReplay(module, parseReplay(text, "goldens/counter.replay"));
if (mismatch) throw new Error(mismatch.message); // the first differing effect or frame, with its ms
```

In `input`, `400:6` is a key-down and a key-up at 400 ms, and `8+`/`8-` give them separately; keys
are `0`-`9`, `*`, `#`, `up` and `down`. `checkReplay(module, replay, { advanceMs: 17 })` also calls
`advance` on that grid, which must change nothing. `recording(module)` wraps a module so that
`lastReplay()` returns the replay text of the session just played.

## Packages

A user game travels as a `nokia-game 1` package, a JSON file of any size:

```json
{ "format": "nokia-game 1", "manifest": { "sdk": 1, "id": "counter", "…": "…" }, "js": "<script>" }
```

or `"wasm": "<base64>"` in place of `js`. The script's completion value is a `GameFactory`. It has
no imports: it receives the SDK as its argument, and a sandbox refuses text with `import(` in it.
The factory's manifest must equal the package's, so the menu a host builds from the data is the
menu the code declares.

`parseGamePackage(dataOrJsonText)` validates a package and returns it with the manifest frozen and
a Wasm module decoded to bytes. It refuses unknown fields. Running the package is the host's job:
a browser host gives it to `@hellotimber/nokia-games-sandbox`; a test evaluates the script with
`(0, eval)(pkg.js)` or passes the bytes to `wasmGame`.

## The Wasm ABI (v1)

`wasmGame(manifest, bytes)` makes a definition from a module. The module imports only functions
of the module `nokia`, and any other import refuses it:

| Import                  | Meaning                                                              |
| ----------------------- | -------------------------------------------------------------------- |
| `random() -> i32`       | the session generator, as `ctx.random`                               |
| `level() -> i32`        | `start.level`                                                        |
| `mode() -> i32`         | the index of the started `play` item among the `play` items, or -1   |
| `choice(i: i32) -> i32` | the stored option of the i-th `choice` item, or -1                   |
| `top_score() -> i32`    | `start.topScore`                                                     |
| `load(ptr, max) -> i32` | copies at most `max` saved bytes into memory; returns how many exist |
| `save(ptr, len) -> i32` | 1 saved, 0 over the manifest's quota                                 |
| `sound(id: i32)`        | 0 `eat`, 1 `crash`                                                   |
| `notes(ptr, count)`     | `count` pairs of little-endian u32 (hz, ms) from memory              |
| `vibrate(ms: i32)`      | as `ctx.vibrate`                                                     |
| `over(score: i32)`      | as `ctx.over`; -1 is no score                                        |

It exports its own `memory` (as large as it declares: there is no cap), `update(now_ms) -> i32`,
`key_down(key, now_ms) -> i32`, `key_up(key, now_ms) -> i32` and `draw() -> i32`. Keys are 0-9 for
the digits, 10 `*`, 11 `#`, 12 up and 13 down. The timed exports return a delay in ms, -1 to sleep
until a key, or (keys only) -2 to keep the pending wake. `draw` returns a pointer to a 504-byte
packed frame in memory, or -1 when the screen has not changed. A trap, any other return value and
a pointer out of bounds fail the session. `packages/nokia-games/examples/dot/dot.wat` is a
complete game in about 130 lines.

## Sandboxed hosts

A host that runs a game in a worker uses the same session surface over messages:
`serveGame(port, load)` is the worker's side, a `localGame` session behind a
`postMessage`/`onmessage` port, and `remoteGameModule(manifest, connect, options)` is the host's
side, a `GameModule` whose sessions cache the newest frame, effects and wake that have arrived.
The host sends a message only for a key and when the last reply's wake falls due, so a sleeping
game exchanges nothing. Every reply is validated as untrusted input, and a watchdog fails the
session (`watchdog`) when a message goes unanswered. `checkRemoteReplay(module, replay)` checks a
replay through such a session. `CONFORMANCE_PACKAGES` and `CONFORMANCE_REPLAY` are a script
package, a Wasm package and the replay both must pass, for testing a host.

## Limits

`src/limits.ts` holds the only caps on a game. Each exists because a broken or hostile game could
otherwise hurt the phone:

| Limit        | Value                                                      | Why                                                              |
| ------------ | ---------------------------------------------------------- | ---------------------------------------------------------------- |
| Frame        | exactly 504 bytes (`PACKED_FRAME_BYTES`)                   | it is the LCD                                                    |
| Minimum wake | `MIN_WAKE_MS` = 10 ms; shorter delays are raised to it     | a game returning 0 cannot busy-loop its host                     |
| Storage      | `storageBytes` ≤ `MAX_STORAGE_BYTES` = 1024                | the bytes live in the phone's own store, rewritten on every save |
| Effects      | 64 effects and 8192 notes per game call                    | bounds the host's work per message                               |
| Clock        | session time and scores below 2^31 (`MAX_SESSION_MS`)      | the Wasm ABI's `i32`; 24.8 days of play                          |
| Watchdog     | `WATCHDOG_MS`: 1000 ms per reply in play, 5000 ms for load | a stuck game in a worker cannot hold the phone                   |

Everything else is the game's choice: the levels, a choice's options, the notes of a sound and
their lengths, the splash's frames and durations, the length of the instructions, how often it
wakes. A package has no size limit and a Wasm module's memory has no cap (both were dropped on
2026-11-10); a host that keeps packages picks storage that holds them. `localGame` enforces the
same limits as a sandbox, so a game that passes in process passes there. Whether a label can be
drawn in the host's fonts is the host's check (`validateStockGame` in `@hellotimber/nokia-os`).

## Tests

```sh
mise exec -- vp run @hellotimber/nokia-games-sdk#test
```

## Game keyboard bindings

A manifest can declare a `keyboard` object with optional `key`, `code` and `alt` dictionaries.
Their values are game keys or the shell's `c` and `navi` keys. For example,
`"keyboard": { "key": { "ArrowUp": "2" }, "code": { "Numpad8": "2" } }` makes both
keys press the phone's 2. Use `code` for physical positions, `key` for named keys, and `alt`
for explicit Alt chords keyed by `KeyboardEvent.key`. The host validates and freezes the
dictionaries with the rest of the manifest and applies them during play.
