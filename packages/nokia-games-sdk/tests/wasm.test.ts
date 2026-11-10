import { describe, expect, it } from "vite-plus/test";
import { compile } from "watr";
import {
  GameScreen,
  createRandom,
  encodeFrame,
  localGame,
  sdk,
  unpackFrame,
  wasmGame,
  type GameEffect,
  type GameFonts,
  type GameKey,
  type GameManifest,
  type GameStart,
} from "../src/index";

const FONTS: GameFonts = { game: sdk.GAME_DIGITS };

const MANIFEST: GameManifest = {
  sdk: 1,
  id: "probe",
  name: "Probe",
  splash: { frames: [encodeFrame(new GameScreen())], steps: [{ frame: 0, ms: 250 }] },
  menu: [
    { kind: "play", slug: "new-game", label: "New game" },
    { kind: "play", slug: "quick", label: "Quick game", mode: "quick" },
    { kind: "choice", slug: "size", label: "Size", options: ["S", "M", "L"], initial: 2 },
    { kind: "choice", slug: "pace", label: "Pace", options: ["Slow", "Fast"], initial: 1 },
  ],
  level: { max: 20, initial: 1 },
  storageBytes: 4,
};

function startOf(overrides: Partial<GameStart> = {}): GameStart {
  return {
    mode: "",
    level: 1,
    choices: { size: 0, pace: 0 },
    seed: 44530,
    topScore: 0,
    storage: new Uint8Array(0),
    ...overrides,
  };
}

interface Parts {
  /** Replaces the exported memory. */
  readonly memory?: string;
  /** Imports and other module fields ahead of the functions. */
  readonly head?: string;
  /** The body of each export; absent: the default (sleep, keep, keep, unchanged). */
  readonly update?: string | false;
  readonly keyDown?: string | false;
  readonly keyUp?: string | false;
  readonly draw?: string | false;
}

/** A module with the four exports; `false` leaves one out. Parameters: `$key`, `$now`. */
function wat(parts: Parts = {}): Uint8Array {
  const fn = (name: string, params: string, body: string | false | undefined, standard: string) =>
    body === false
      ? ""
      : `(func (export "${name}") ${params} (result i32) ${body === undefined ? standard : body})`;
  return compile(`(module
    ${parts.head ?? ""}
    ${parts.memory ?? '(memory (export "memory") 1)'}
    ${fn("update", "(param $now i32)", parts.update, "(i32.const -1)")}
    ${fn("key_down", "(param $key i32) (param $now i32)", parts.keyDown, "(i32.const -2)")}
    ${fn("key_up", "(param $key i32) (param $now i32)", parts.keyUp, "(i32.const -2)")}
    ${fn("draw", "", parts.draw, "(i32.const -1)")}
  )`);
}

const VIBRATE = '(import "nokia" "vibrate" (func $vibrate (param i32)))';
const OVER = '(import "nokia" "over" (func $over (param i32)))';
const SAVE = '(import "nokia" "save" (func $save (param i32 i32) (result i32)))';

function play(parts: Parts, start = startOf(), manifest = MANIFEST) {
  return localGame(wasmGame(manifest, wat(parts))).start(start, FONTS);
}

function vibrations(effects: readonly GameEffect[]): number[] {
  return effects.flatMap((effect) => (effect.kind === "vibrate" ? [effect.ms] : []));
}

describe("wasmGame: the module's shape", () => {
  it("gives a definition with the checked manifest", () => {
    const definition = wasmGame(MANIFEST, wat());
    expect(definition.manifest).toEqual(MANIFEST);
    expect(Object.isFrozen(definition.manifest)).toBe(true);
    expect(() => wasmGame({ ...MANIFEST, id: "Not Kebab" }, wat())).toThrow(
      "Invalid game manifest: id",
    );
  });

  it("refuses bytes that are not a module", () => {
    expect(() => wasmGame(MANIFEST, Uint8Array.of(1, 2, 3))).toThrow(/^Invalid game module: /);
  });

  it("refuses an import outside the ABI, naming it", () => {
    expect(() =>
      wasmGame(MANIFEST, wat({ head: '(import "env" "log" (func (param i32)))' })),
    ).toThrow("Invalid game module: unknown import env.log");
    expect(() => wasmGame(MANIFEST, wat({ head: '(import "nokia" "fetch" (func))' }))).toThrow(
      "Invalid game module: unknown import nokia.fetch",
    );
  });

  it("refuses an ABI import of the wrong kind", () => {
    expect(() =>
      wasmGame(MANIFEST, wat({ head: '(import "nokia" "random" (global i32))' })),
    ).toThrow("Invalid game module: import nokia.random is a global, not a function");
  });

  it("requires the module to export its memory", () => {
    expect(() => wasmGame(MANIFEST, wat({ memory: "" }))).toThrow(
      "Invalid game module: it does not export the memory memory",
    );
    expect(() => wasmGame(MANIFEST, wat({ memory: "(memory 1)" }))).toThrow(
      "Invalid game module: it does not export the memory memory",
    );
    expect(() =>
      wasmGame(MANIFEST, wat({ memory: '(global (export "memory") i32 (i32.const 0))' })),
    ).toThrow("Invalid game module: it does not export the memory memory");
  });

  it("has no memory to import", () => {
    expect(() =>
      wasmGame(MANIFEST, wat({ memory: '(import "nokia" "memory" (memory 1))' })),
    ).toThrow("Invalid game module: unknown import nokia.memory");
  });

  it.each([
    ["update", { update: false }],
    ["key_down", { keyDown: false }],
    ["key_up", { keyUp: false }],
    ["draw", { draw: false }],
  ] as const)("requires the export %s", (name, parts) => {
    expect(() => wasmGame(MANIFEST, wat(parts))).toThrow(
      `Invalid game module: it does not export the function ${name}`,
    );
  });

  it("requires each export to be a function", () => {
    const bytes = wat({ draw: false, head: '(global (export "draw") i32 (i32.const 0))' });
    expect(() => wasmGame(MANIFEST, bytes)).toThrow(
      "Invalid game module: it does not export the function draw",
    );
  });
});

describe("wasmGame: memory", () => {
  it("is as large as the module declares, and the host follows it as it grows", () => {
    const session = play({
      head: SAVE + VIBRATE,
      memory: '(memory (export "memory") 32)',
      // 32 pages at first (2 MiB); 32 more are granted. The save is read from the last page.
      update: `
        (call $vibrate (memory.size))
        (call $vibrate (i32.add (memory.grow (i32.const 32)) (i32.const 100)))
        (i32.store8 (i32.const 4194303) (i32.const 7))
        (drop (call $save (i32.const 4194303) (i32.const 1)))
        (i32.const -1)`,
    });
    expect(session.failure).toBeUndefined();
    const effects = session.drain();
    expect(vibrations(effects)).toEqual([32, 132]);
    expect(
      effects.flatMap((effect) => (effect.kind === "save" ? [[...effect.bytes]] : [])),
    ).toEqual([[7]]);
  });

  it("gives every session a memory of its own", () => {
    const module = localGame(
      wasmGame(
        MANIFEST,
        wat({
          head: VIBRATE,
          update: `
            (i32.store8 (i32.const 0) (i32.add (i32.load8_u (i32.const 0)) (i32.const 1)))
            (call $vibrate (i32.load8_u (i32.const 0)))
            (i32.const -1)`,
        }),
      ),
    );
    expect(vibrations(module.start(startOf(), FONTS).drain())).toEqual([1]);
    expect(vibrations(module.start(startOf(), FONTS).drain())).toEqual([1]);
  });
});

describe("wasmGame: calls", () => {
  it("numbers the keys 0-9, then *, #, up and down", () => {
    const session = play({
      head: VIBRATE,
      keyDown: "(call $vibrate (i32.add (local.get $key) (i32.const 1))) (i32.const -2)",
      keyUp: "(call $vibrate (i32.add (local.get $key) (i32.const 101))) (i32.const -2)",
    });
    const keys: GameKey[] = [
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "*",
      "#",
      "up",
      "down",
    ];
    keys.forEach((key, i) => {
      session.keyDown(key, i * 10);
      session.keyUp(key, i * 10 + 5);
    });
    expect(vibrations(session.drain())).toEqual(keys.flatMap((_, code) => [code + 1, code + 101]));
    expect(session.failure).toBeUndefined();
  });

  it("passes the session time to every timed export", () => {
    const session = play({
      head: VIBRATE,
      update:
        "(call $vibrate (i32.add (local.get $now) (i32.const 1))) (select (i32.const 250) (i32.const -1) (i32.eqz (local.get $now)))",
      keyDown: "(call $vibrate (local.get $now)) (i32.const -2)",
      keyUp: "(call $vibrate (local.get $now)) (i32.const -2)",
    });
    session.keyDown("5", 100);
    session.keyUp("5", 180);
    session.advance(400);
    expect(session.drain().map((effect) => [effect.at, (effect as { ms: number }).ms])).toEqual([
      [0, 1],
      [100, 100],
      [180, 180],
      [250, 251],
    ]);
  });

  it("reads a timed export's value as a delay, -1 as sleep and a key's -2 as keep", () => {
    // key_down returns its key code minus two: "0" keeps, "1" sleeps, "2" asks for 0 ms.
    const session = play({
      update: "(select (i32.const 500) (i32.const -1) (i32.eqz (local.get $now)))",
      keyDown: "(i32.sub (local.get $key) (i32.const 2))",
      keyUp: "(i32.sub (local.get $key) (i32.const 2))",
    });
    expect(session.wake()).toBe(500);
    session.keyDown("0", 100);
    expect(session.wake()).toBe(500);
    session.keyDown("down", 110);
    expect(session.wake()).toBe(121); // key code 13: a delay of 11 ms
    session.keyDown("2", 112);
    expect(session.wake()).toBe(122); // 0 ms is raised to the minimum wake
    session.keyDown("1", 115);
    expect(session.wake()).toBeNull();
    session.keyUp("down", 120);
    expect(session.wake()).toBe(131);
    session.keyUp("0", 121);
    expect(session.wake()).toBe(131);
    session.keyUp("1", 122);
    expect(session.wake()).toBeNull();
    expect(session.failure).toBeUndefined();
  });

  it("fails on -2 from update and on any other negative value", () => {
    expect(play({ update: "(i32.const -2)" }).failure).toBe(
      "wake: -2 is not a delay in ms or null",
    );
    expect(play({ update: "(i32.const -3)" }).failure).toBe(
      "wake: -3 is not a delay in ms or null",
    );
    const down = play({ keyDown: "(i32.const -3)" });
    down.keyDown("5", 10);
    expect(down.failure).toBe("wake: -3 is not a delay in ms or null");
    const up = play({ keyUp: "(i32.const -2147483648)" });
    up.keyDown("5", 10);
    expect(up.failure).toBeUndefined();
    up.keyUp("5", 20);
    expect(up.failure).toBe("wake: -2147483648 is not a delay in ms or null");
  });

  it("fails on a trap", () => {
    const session = play({ keyDown: "(unreachable)" });
    expect(session.failure).toBeUndefined();
    session.keyDown("5", 10);
    expect(session.failure).toMatch(/^game: /);
    expect(play({ update: "(i32.div_u (i32.const 1) (i32.const 0))" }).failure).toMatch(/^game: /);
  });
});

describe("wasmGame: draw", () => {
  const FRAME = new GameScreen();
  FRAME.set(0, 0);
  FRAME.set(9, 0);
  FRAME.set(83, 47);
  // 0x80 at byte 0, 0x40 at byte 1 and 0x01 at byte 503.
  const DATA = `(data (i32.const 4096) "\\80\\40") (data (i32.const 4599) "\\01")`;

  it("reads the packed frame at the pointer draw returns", () => {
    const session = play({ head: DATA, draw: "(i32.const 4096)" });
    expect(session.frame()).toEqual(FRAME.pack());
    expect(unpackFrame(session.frame()!)).toEqual(FRAME.pixels);
  });

  it("keeps the frame while draw returns -1", () => {
    const session = play({
      head: `${DATA} (global $drawn (mut i32) (i32.const 0))`,
      draw: `
        (if (result i32) (global.get $drawn)
          (then (i32.store8 (i32.const 4096) (i32.const 255)) (i32.const -1))
          (else (global.set $drawn (i32.const 1)) (i32.const 4096)))`,
    });
    const first = session.frame();
    session.keyDown("5", 10);
    expect(session.frame()).toBe(first);
    expect(session.frame()).toEqual(FRAME.pack());
    expect(session.failure).toBeUndefined();
  });

  it("is blank until the module draws", () => {
    expect(play({}).frame()).toEqual(new Uint8Array(504));
  });

  it("accepts a frame that ends with the memory", () => {
    const session = play({ draw: `(i32.const ${65536 - 504})` });
    expect(session.failure).toBeUndefined();
    expect(session.frame()).toEqual(new Uint8Array(504));
  });

  it.each([65536 - 503, 65536, -2, -2147483648])("fails on the pointer %i", (pointer) => {
    const session = play({ draw: `(i32.const ${pointer})` });
    expect(session.failure).toMatch(/^game: draw: /);
    expect(session.frame()).toBeUndefined();
  });
});

describe("wasmGame: imports", () => {
  it("random is the session generator", () => {
    const session = play({
      head: `(import "nokia" "random" (func $random (result i32))) ${SAVE}`,
      update: `
        (i32.store (i32.const 0) (call $random))
        (drop (call $save (i32.const 0) (i32.const 4)))
        (select (i32.const 100) (i32.const -1) (i32.lt_u (local.get $now) (i32.const 300)))`,
    });
    session.advance(1000);
    const random = createRandom(44530);
    const saved = session.drain().map((effect) => {
      const bytes = (effect as { bytes: Uint8Array }).bytes;
      return new DataView(bytes.buffer).getUint32(0, true);
    });
    expect(saved).toEqual([random(), random(), random(), random()]);
  });

  it("level, mode, choice and top_score read the start", () => {
    const parts: Parts = {
      head: `${VIBRATE}
        (import "nokia" "level" (func $level (result i32)))
        (import "nokia" "mode" (func $mode (result i32)))
        (import "nokia" "choice" (func $choice (param i32) (result i32)))
        (import "nokia" "top_score" (func $top_score (result i32)))`,
      update: `
        (call $vibrate (call $level))
        (call $vibrate (i32.add (call $mode) (i32.const 10)))
        (call $vibrate (i32.add (call $choice (i32.const 0)) (i32.const 20)))
        (call $vibrate (i32.add (call $choice (i32.const 1)) (i32.const 30)))
        (call $vibrate (i32.add (call $choice (i32.const 2)) (i32.const 40)))
        (call $vibrate (i32.add (call $choice (i32.const -1)) (i32.const 50)))
        (call $vibrate (i32.add (call $top_score) (i32.const 60)))
        (i32.const -1)`,
    };
    const start = startOf({ mode: "quick", level: 17, choices: { size: 1 }, topScore: 5124 });
    // The second play item; `size` as stored and `pace` at its manifest default; no third choice.
    expect(vibrations(play(parts, start).drain())).toEqual([17, 11, 21, 31, 39, 49, 5184]);
    expect(vibrations(play(parts, startOf({ mode: "" })).drain())[1]).toBe(10);
    expect(vibrations(play(parts, startOf({ mode: "other" })).drain())[1]).toBe(9);
  });

  it("load copies the saved bytes and returns how many there are", () => {
    const session = play(
      {
        head: `${VIBRATE} ${SAVE}
          (import "nokia" "load" (func $load (param i32 i32) (result i32)))`,
        // Room for two of the three saved bytes: the third stays as the memory was.
        update: `
          (i32.store8 (i32.const 102) (i32.const 9))
          (call $vibrate (call $load (i32.const 100) (i32.const 2)))
          (call $vibrate (i32.add (call $save (i32.const 100) (i32.const 3)) (i32.const 10)))
          (call $vibrate (i32.add (call $save (i32.const 100) (i32.const 5)) (i32.const 10)))
          (i32.const -1)`,
      },
      startOf({ storage: Uint8Array.of(1, 2, 3) }),
    );
    expect(session.failure).toBeUndefined();
    expect(session.drain()).toEqual([
      { kind: "vibrate", at: 0, ms: 3 },
      { kind: "save", at: 0, bytes: Uint8Array.of(1, 2, 9) },
      { kind: "vibrate", at: 0, ms: 11 },
      // Five bytes are over the manifest's quota of four: nothing is saved.
      { kind: "vibrate", at: 0, ms: 10 },
    ]);
  });

  it("fails on a load or a save outside memory", () => {
    const load = '(import "nokia" "load" (func $load (param i32 i32) (result i32)))';
    expect(
      play(
        {
          head: load,
          update: "(drop (call $load (i32.const 65535) (i32.const 4))) (i32.const -1)",
        },
        startOf({ storage: Uint8Array.of(1, 2) }),
      ).failure,
    ).toMatch(/^game: load: /);
    expect(
      play({
        head: SAVE,
        update: "(drop (call $save (i32.const 65535) (i32.const 2))) (i32.const -1)",
      }).failure,
    ).toMatch(/^game: save: /);
    expect(
      play({
        head: SAVE,
        update: "(drop (call $save (i32.const 0) (i32.const -1))) (i32.const -1)",
      }).failure,
    ).toMatch(/^game: save: /);
  });

  it("sound plays the captured programs by number", () => {
    const head = '(import "nokia" "sound" (func $sound (param i32)))';
    const session = play({
      head,
      update: "(call $sound (i32.const 0)) (call $sound (i32.const 1)) (i32.const -1)",
    });
    expect(session.drain()).toEqual([
      { kind: "sound", at: 0, sound: "eat" },
      { kind: "sound", at: 0, sound: "crash" },
    ]);
    expect(play({ head, update: "(call $sound (i32.const 2)) (i32.const -1)" }).failure).toMatch(
      /^effect: /,
    );
  });

  describe("notes", () => {
    const head = `(import "nokia" "notes" (func $notes (param i32 i32)))
      (data (i32.const 256) "\\b8\\01\\00\\00\\64\\00\\00\\00\\40\\0d\\03\\00\\e8\\03\\00\\00\\00\\00\\00\\00\\0a\\00\\00\\00")`;

    it("reads pairs of little-endian u32: hz, then ms", () => {
      const session = play({
        head,
        update: `
          (call $notes (i32.const 256) (i32.const 2))
          (call $notes (i32.const 256) (i32.const 0))
          (i32.const -1)`,
      });
      expect(session.failure).toBeUndefined();
      expect(session.drain()).toEqual([
        {
          kind: "sound",
          at: 0,
          sound: {
            notes: [
              { hz: 440, ms: 100 },
              { hz: 200_000, ms: 1000 },
            ],
          },
        },
        { kind: "sound", at: 0, sound: { notes: [] } },
      ]);
    });

    it("fails on a note of 0 Hz, as ctx.sound does", () => {
      const session = play({
        head,
        update: "(call $notes (i32.const 256) (i32.const 3)) (i32.const -1)",
      });
      expect(session.failure).toMatch(/^effect: note 2 /);
    });

    it("fails on notes outside memory", () => {
      expect(
        play({ head, update: "(call $notes (i32.const 65532) (i32.const 1)) (i32.const -1)" })
          .failure,
      ).toMatch(/^game: notes: /);
      expect(
        play({ head, update: "(call $notes (i32.const 0) (i32.const -1)) (i32.const -1)" }).failure,
      ).toMatch(/^game: notes: /);
    });

    it("holds a call to the notes bound of D19", () => {
      const session = play({
        head: '(import "nokia" "notes" (func $notes (param i32 i32)))',
        // Every note must be a positive hz and ms, so the page is filled with ones first.
        update: `
          (drop (memory.grow (i32.const 1)))
          (memory.fill (i32.const 0) (i32.const 1) (i32.const 131072))
          (call $notes (i32.const 0) (i32.const 8192))
          (i32.const -1)`,
        keyDown: "(call $notes (i32.const 0) (i32.const 8193)) (i32.const -2)",
      });
      expect(session.failure).toBeUndefined();
      session.keyDown("5", 10);
      expect(session.failure).toMatch(/^limit: /);
    });
  });

  it("vibrate is ctx.vibrate", () => {
    const session = play({
      head: VIBRATE,
      update: "(call $vibrate (i32.const 480)) (i32.const -1)",
    });
    expect(session.drain()).toEqual([{ kind: "vibrate", at: 0, ms: 480 }]);
    expect(
      play({ head: VIBRATE, update: "(call $vibrate (i32.const 0)) (i32.const -1)" }).failure,
    ).toMatch(/^effect: /);
  });

  it("over ends the session; -1 is no score", () => {
    const scored = play({ head: OVER, update: "(call $over (i32.const 5124)) (i32.const 100)" });
    expect(scored.drain()).toEqual([{ kind: "over", at: 0, score: 5124 }]);
    expect(scored.wake()).toBeNull();
    const plain = play({ head: OVER, update: "(call $over (i32.const -1)) (i32.const -1)" });
    expect(plain.drain()).toEqual([{ kind: "over", at: 0, score: undefined }]);
    expect(plain.failure).toBeUndefined();
    expect(
      play({ head: OVER, update: "(call $over (i32.const -2)) (i32.const -1)" }).failure,
    ).toMatch(/^effect: /);
  });
});
