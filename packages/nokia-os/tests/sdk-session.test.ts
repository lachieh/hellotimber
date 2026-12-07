// Plan 28 Task 8: SDK games on the phone. The session widget on the kernel clock (the calls a
// game gets and the ms they carry are exact, D11), suspend and Continue, the stock end screens,
// the effects through the sounder and the record, a session whose answers arrive late, and
// `StockPhoneConfig.games`.
import type { PhoneKey } from "@hellotimber/phone-core";
import {
  CONFORMANCE_JS,
  CONFORMANCE_MANIFEST,
  CONFORMANCE_REPLAY,
  CONFORMANCE_WASM,
  encodeBase64,
  localGame,
  mixSeed,
  parseReplay,
  sdk,
  unpackFrame,
  wasmGame,
  type GameDefinition,
  type GameEffect,
  type GameFactory,
  type GameModule,
  type GameSession,
} from "@hellotimber/nokia-games-sdk";
import type { StockCue } from "@hellotimber/nokia-kit/system/cues";
import { GAME_NOTE_VOLUME } from "@hellotimber/nokia-kit/system/sounder";
import { timelineById } from "@hellotimber/nokia-kit/ui/timelines";
import { note } from "@hellotimber/nokia-kit/ui/widgets/note";
import { describe, expect, it } from "vite-plus/test";
import { StockEeprom } from "../src/firmware/eeprom";
import { createSdkShell, GAME_ERROR_LINES, SESSION_STEP_MAX_MS } from "../src/games/sdk/session";
import {
  createMemoryStorage,
  createStockPhone,
  validateStockGame,
  type StockPhoneConfig,
  type StockSoundEvent,
  type StockStorage,
} from "../src/index";
import { gameOver } from "../src/widgets/game-over";
import { flowRig } from "./support/flow-rig.ts";
import { createRig, type Rig } from "./support/rig.ts";
import {
  fixtureFrame,
  fixtureGame,
  PLAIN_MANIFEST,
  PROBE_MANIFEST,
  PROBE_TUNE,
  PROBE_VIBRATE_MS,
  type FixtureGame,
} from "./support/sdk-fixture.ts";
import { soundStorage, type SettingChoices } from "./support/sound-scenarios.ts";

const KEY = "nokia-os/sdk-games";
const SEED = 7;

interface StampedCue {
  readonly cue: StockCue;
  readonly atMs: number;
}

/** What a spied module saw of the shell: every session it started and the calls into each. */
interface Spy {
  readonly module: GameModule;
  /** The session ms of every `advance`, across sessions. */
  readonly advances: number[];
  /** How many sessions were disposed. */
  disposed: number;
}

/** `module`, recording the `advance` and `dispose` calls the shell makes. */
function spied(module: GameModule): Spy {
  const spy: Spy = {
    advances: [],
    disposed: 0,
    module: {
      manifest: module.manifest,
      start(start, fonts) {
        const session = module.start(start, fonts);
        return {
          keyDown: (key, at) => session.keyDown(key, at),
          keyUp: (key, at) => session.keyUp(key, at),
          advance(at) {
            spy.advances.push(at);
            session.advance(at);
          },
          wake: () => session.wake(),
          frame: () => session.frame(),
          drain: () => session.drain(),
          get failure() {
            return session.failure;
          },
          dispose() {
            spy.disposed++;
            session.dispose();
          },
        };
      },
    },
  };
  return spy;
}

interface GameRig {
  readonly rig: Rig;
  readonly fixture: FixtureGame;
  readonly spy: Spy;
  readonly cues: StampedCue[];
  readonly storage: StockStorage;
  /** The phone's `sdk-games` record as stored. */
  record(): unknown;
  /** Select on the game menu's entry `label` (default: the selected one); returns the kernel time. */
  open(label?: string): number;
  /** The LCD now. */
  pixels(): number[];
}

/**
 * A powered-on phone with `fixture` (and `others`) as extra games, at the fixture's game menu.
 * Its New game takes SEED and its cues are collected instead of played, unless `sounder`.
 */
function gameRig(
  options: {
    fixture?: FixtureGame;
    others?: readonly GameModule[];
    storage?: StockStorage;
    sounder?: boolean;
    config?: Partial<StockPhoneConfig>;
    seed?: number | null;
  } = {},
): GameRig {
  const fixture = options.fixture ?? fixtureGame();
  const spy = spied(fixture.module);
  const cues: StampedCue[] = [];
  const storage = options.storage ?? createMemoryStorage();
  const rig = createRig(
    {
      carrier: "Orange F",
      boot: "skip",
      storage,
      games: [spy.module, ...(options.others ?? [])],
      ...options.config,
    },
    {
      ...(options.seed === null ? {} : { seed: options.seed ?? SEED }),
      ...(options.sounder
        ? {}
        : { cues: { cue: (cue: StockCue, atMs: number) => void cues.push({ cue, atMs }) } }),
    },
  );
  rig.press("power", 1000);
  rig.advance(1000);
  const id = fixture.module.manifest.id;
  rig.phone.navigate(`menu/games/${id}`);
  rig.advance(100);
  return {
    rig,
    fixture,
    spy,
    cues,
    storage,
    record: () => JSON.parse(storage.getItem(KEY) ?? "null") as unknown,
    open(label) {
      const screen = rig.phone.screen;
      if (screen.kind !== "list") throw new Error(`Expected the game menu, got ${screen.kind}.`);
      const want = label === undefined ? screen.selected : screen.items.indexOf(label);
      if (want < 0) throw new Error(`No "${label}" in ${screen.items.join(", ")}.`);
      for (let i = screen.selected; i !== want; i = (i + 1) % screen.items.length) {
        rig.press("down");
      }
      rig.press("navi");
      return rig.now;
    },
    pixels: () => Array.from(rig.paint().pixels),
  };
}

const frame = (count: number, marker?: number): number[] =>
  Array.from(unpackFrame(fixtureFrame(count, marker)));

function menu(rig: Rig) {
  const screen = rig.phone.screen;
  if (screen.kind !== "list") throw new Error(`Expected the game menu, got ${screen.kind}.`);
  return screen;
}

/** The menu is back on New game, on the window's top row. */
function expectNewGameOnTop(rig: Rig, path = "menu/games/probe"): void {
  expect(rig.phone.path).toBe(path);
  const screen = menu(rig);
  expect(screen.selected).toBe(0);
  expect(screen.windowTop).toBe(0);
  expect(screen.items).not.toContain("Continue");
}

describe("the session widget (D4, D6)", () => {
  it("New game runs update(0) with the stored start and shows its frame", () => {
    const g = gameRig();
    const before = g.rig.now;
    g.open();
    expect(g.fixture.calls).toEqual([{ call: "update", at: 0 }]);
    expect(g.fixture.starts).toHaveLength(1);
    const start = g.fixture.starts[0]!;
    expect({ ...start, storage: Array.from(start.storage) }).toEqual({
      mode: "",
      level: 3,
      choices: { mazes: 0 },
      seed: SEED,
      topScore: 0,
      storage: [],
    });
    expect(g.rig.now).toBe(before);
    const screen = g.rig.phone.screen;
    expect(screen.kind === "custom" && screen.appId).toBe("stock:games/probe/new-game");
    expect(g.rig.phone.path).toBe("menu/games/probe/new-game");
    expect(g.pixels()).toEqual(frame(1));
    g.rig.advance(1);
    expect(g.pixels()).toEqual(frame(1));
  });

  it("starts a play item's mode, and from the stored level, choices, top score and bytes", () => {
    const storage = createMemoryStorage();
    storage.setItem(
      KEY,
      JSON.stringify({
        version: 1,
        games: { probe: { topScore: 45, level: 17, choices: { mazes: 1 }, data: "AQID" } },
      }),
    );
    const g = gameRig({ storage });
    g.open("Sleepy game");
    const start = g.fixture.starts[0]!;
    expect({ ...start, storage: Array.from(start.storage) }).toEqual({
      mode: "sleep",
      level: 17,
      choices: { mazes: 1 },
      seed: SEED,
      topScore: 45,
      storage: [1, 2, 3],
    });
    expect(g.rig.phone.path).toBe("menu/games/probe/sleepy");
  });

  it("runs each wake at its exact session ms; the screen changes at the tick of the wake", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(99);
    expect(g.fixture.calls).toEqual([{ call: "update", at: 0 }]);
    expect(g.pixels()).toEqual(frame(1));
    g.rig.advance(1);
    expect(g.fixture.calls).toEqual([
      { call: "update", at: 0 },
      { call: "update", at: 100 },
    ]);
    expect(g.pixels()).toEqual(frame(2));
    g.rig.advance(250);
    expect(g.fixture.calls.map((call) => call.at)).toEqual([0, 100, 200, 300]);
    expect(g.pixels()).toEqual(frame(4));
    // One `advance` per due wake, and none between them.
    expect(g.spy.advances).toEqual([100, 200, 300]);
  });

  it("runs every wake of a tick that spans several, each at its own time", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(250, 250);
    expect(g.fixture.calls).toEqual([
      { call: "update", at: 0 },
      { call: "update", at: 100 },
      { call: "update", at: 200 },
    ]);
    expect(g.spy.advances).toEqual([250]);
    expect(g.pixels()).toEqual(frame(3));
    // The next wake is still due at 300, not a period after the late tick.
    g.rig.advance(50, 50);
    expect(g.fixture.calls.at(-1)).toEqual({ call: "update", at: 300 });
  });

  it("moves the session time at most SESSION_STEP_MAX_MS in one tick (a host that stopped ticking)", () => {
    const g = gameRig();
    g.open();
    // A hidden tab: no tick for a minute, then one.
    g.rig.advance(60_000, 60_000);
    expect(g.spy.advances).toEqual([SESSION_STEP_MAX_MS]);
    expect(g.fixture.calls.at(-1)).toEqual({ call: "update", at: SESSION_STEP_MAX_MS });
    // Play goes on from there at the kernel's pace.
    g.rig.advance(100, 100);
    expect(g.fixture.calls.at(-1)).toEqual({ call: "update", at: SESSION_STEP_MAX_MS + 100 });
  });

  it("does not call a sleeping game, however many ticks pass", () => {
    const g = gameRig();
    g.open("Sleepy game");
    g.rig.advance(5000);
    expect(g.fixture.calls).toEqual([{ call: "update", at: 0 }]);
    expect(g.spy.advances).toEqual([]);
    // A key wakes it at the session time it goes down at.
    g.rig.hold("9");
    expect(g.fixture.calls.at(-1)).toEqual({ call: "keyDown", key: "9", at: 5000 });
    g.rig.advance(250);
    expect(g.fixture.calls.at(-1)).toEqual({ call: "update", at: 5250 });
    expect(g.spy.advances).toEqual([5250]);
  });

  it("forwards key-downs and key-ups with their session ms", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(42);
    g.rig.hold("up");
    expect(g.pixels()).toEqual(frame(1, 38));
    g.rig.advance(30);
    g.rig.release("up");
    g.rig.advance(10);
    g.rig.press("#" as PhoneKey);
    expect(g.fixture.calls).toEqual([
      { call: "update", at: 0 },
      { call: "keyDown", key: "up", at: 42 },
      { call: "keyUp", key: "up", at: 72 },
      { call: "keyDown", key: "#", at: 82 },
    ]);
  });

  it("keeps a key's pending wake unless the key returns one", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(60);
    g.rig.press("down");
    g.rig.advance(40);
    expect(g.fixture.calls.at(-1)).toEqual({ call: "update", at: 100 });
    // 9 asks for a wake 250 ms after the key instead.
    g.rig.advance(20);
    g.rig.press("9");
    g.rig.advance(249);
    expect(g.fixture.calls.at(-1)).toEqual({ call: "keyUp", key: "9", at: 120 });
    g.rig.advance(1);
    expect(g.fixture.calls.at(-1)).toEqual({ call: "update", at: 370 });
  });

  it("never sends the power key to the game", () => {
    const g = gameRig();
    g.open("Sleepy game");
    g.rig.hold("power");
    g.rig.release("power");
    expect(g.fixture.calls).toEqual([{ call: "update", at: 0 }]);
  });
});

describe("suspend and Continue (D5)", () => {
  for (const key of ["navi", "c"] as const) {
    it(`${key} suspends the game to its menu, on Continue on the top row`, () => {
      const g = gameRig();
      g.open();
      g.rig.advance(150);
      g.rig.hold(key);
      expect(g.rig.phone.path).toBe("menu/games/probe");
      const screen = menu(g.rig);
      expect(screen.items[0]).toBe("Continue");
      expect(screen.selected).toBe(0);
      expect(screen.windowTop).toBe(0);
      g.rig.release(key);
      expect(g.rig.phone.path).toBe("menu/games/probe");
      expect(g.spy.disposed).toBe(0);
      expect(g.cues).toEqual([{ cue: { kind: "stop" }, atMs: g.rig.now }]);
    });
  }

  it("releases the game keys still held when the game suspends, at the suspension time", () => {
    const g = gameRig();
    g.open("Sleepy game");
    g.rig.advance(40);
    g.rig.hold("2");
    g.rig.hold("down");
    g.rig.advance(25);
    g.rig.hold("navi");
    expect(g.fixture.calls).toEqual([
      { call: "update", at: 0 },
      { call: "keyDown", key: "2", at: 40 },
      { call: "keyDown", key: "down", at: 40 },
      { call: "keyUp", key: "2", at: 65 },
      { call: "keyUp", key: "down", at: 65 },
    ]);
    const calls = g.fixture.calls.length;
    // Their real releases come after the game left: it sees none of them.
    g.rig.release("navi");
    g.rig.release("2");
    g.rig.release("down");
    g.rig.advance(100);
    expect(g.fixture.calls).toHaveLength(calls);
  });

  it("sends no key-up for a key the game never saw go down", () => {
    const g = gameRig();
    g.open("Sleepy game");
    g.rig.advance(10);
    g.rig.hold("2");
    g.rig.hold("navi");
    g.rig.release("navi");
    g.rig.advance(500);
    // Continue while 2 is still down from before: its release is not the new screen's.
    g.rig.press("navi");
    expect(g.rig.phone.path).toBe("menu/games/probe/continue");
    const calls = g.fixture.calls.length;
    g.rig.release("2");
    g.rig.advance(100);
    expect(g.fixture.calls).toHaveLength(calls);
    expect(g.fixture.calls.filter((call) => call.call === "keyUp")).toEqual([
      { call: "keyUp", key: "2", at: 10 },
    ]);
  });

  it("stands the session time while suspended; Continue's board stands until a key", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(150);
    g.rig.press("navi");
    const calls = [
      { call: "update", at: 0 },
      { call: "update", at: 100 },
    ];
    expect(g.fixture.calls).toEqual(calls);
    g.rig.advance(5000);
    expect(g.fixture.calls).toEqual(calls);

    g.rig.press("navi");
    expect(g.rig.phone.path).toBe("menu/games/probe/continue");
    // Continue is gone from the menu while the game is on screen.
    expect(g.pixels()).toEqual(frame(2));
    g.rig.advance(2000);
    expect(g.fixture.calls).toEqual(calls);
    expect(g.pixels()).toEqual(frame(2));
    expect(g.spy.advances).toEqual([100]);

    // The key is delivered at the time the game was suspended at; the pending wake (200)
    // resumes from there.
    g.rig.hold("up");
    expect(g.fixture.calls.at(-1)).toEqual({ call: "keyDown", key: "up", at: 150 });
    g.rig.advance(49);
    expect(g.fixture.calls).toHaveLength(3);
    g.rig.advance(1);
    expect(g.fixture.calls.at(-1)).toEqual({ call: "update", at: 200 });
    expect(g.fixture.starts).toHaveLength(1);
  });

  it("suspends again from Continue's standing board", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(150);
    g.rig.press("c");
    g.rig.press("navi");
    g.rig.advance(300);
    g.rig.press("c");
    expect(menu(g.rig).items[0]).toBe("Continue");
    g.rig.press("navi");
    g.rig.press("down");
    g.rig.advance(50);
    expect(g.fixture.calls.map((call) => call.at)).toEqual([0, 100, 150, 150, 200]);
  });

  it("keeps the suspended game through standby; power-off disposes it", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(150);
    g.rig.press("navi");
    g.rig.press("c", 1500);
    expect(g.rig.phone.path).toBe("standby");
    g.rig.advance(3000);
    g.rig.phone.navigate("menu/games/probe");
    expect(menu(g.rig).items[0]).toBe("Continue");
    expect(g.spy.disposed).toBe(0);

    g.rig.press("c", 1500);
    g.rig.press("power", 1500);
    expect(g.rig.phone.screen.kind).toBe("off");
    expect(g.spy.disposed).toBe(1);
    g.rig.advance(500);
    g.rig.press("power", 1000);
    g.rig.advance(1000);
    g.rig.phone.navigate("menu/games/probe");
    expect(menu(g.rig).items[0]).toBe("New game");
  });

  it("New game discards the suspended game and starts another", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(150);
    g.rig.press("navi");
    g.open("New game");
    expect(g.spy.disposed).toBe(1);
    expect(g.fixture.starts).toHaveLength(2);
    expect(g.fixture.calls.at(-1)).toEqual({ call: "update", at: 0 });
    expect(g.pixels()).toEqual(frame(1));
  });

  it("ends a game left by a path or by power-off while it plays", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(50);
    g.rig.phone.navigate("menu/games");
    expect(g.spy.disposed).toBe(1);
    g.rig.advance(500);
    expect(g.fixture.calls).toEqual([{ call: "update", at: 0 }]);
    g.rig.phone.navigate("menu/games/probe");
    expect(menu(g.rig).items[0]).toBe("New game");
  });

  it("quits a game that does not suspend: Navi and C return to its menu, the session disposed", () => {
    for (const key of ["navi", "c"] as const) {
      const g = gameRig({ fixture: fixtureGame(PLAIN_MANIFEST) });
      g.open();
      g.rig.advance(120);
      g.rig.hold("5");
      g.rig.press(key);
      expect(g.rig.phone.path, key).toBe("menu/games/plain");
      expect(menu(g.rig).items, key).toEqual(["Play"]);
      expect(g.spy.disposed, key).toBe(1);
      expect(g.fixture.calls.at(-1), key).toEqual({ call: "keyUp", key: "5", at: 120 });
      expect(g.cues.at(-1)?.cue, key).toEqual({ kind: "stop" });
    }
  });
});

describe("interruptions (plans 21 and 22)", () => {
  /** The game screen as a flow of its own, over a shell whose phone events the test raises. */
  function interruptible(fixture = fixtureGame()) {
    let events = 0;
    const cues: StampedCue[] = [];
    const flowNow = { now: 0 };
    const shell = createSdkShell({
      eeprom: new StockEeprom(createMemoryStorage()),
      games: {
        cues: { cue: (cue, atMs) => void cues.push({ cue, atMs }) },
        now: () => flowNow.now,
        events: () => events,
      },
      seed: () => SEED,
    });
    const flow = flowRig(() => shell.play(fixture.module, ""));
    const advance = (ms: number): void => {
      for (let i = 0; i < ms; i++) {
        flowNow.now++;
        flow.advance(1);
      }
    };
    return { flow, shell, fixture, cues, advance, raise: () => void events++ };
  }

  it("a ring suspends the game once the call is off the screen", () => {
    const g = interruptible();
    g.advance(130);
    g.flow.session.onInterrupted?.();
    expect(g.flow.exits).toEqual([]);
    g.advance(1);
    expect(g.flow.exits.map((exit) => exit.options)).toEqual([{ select: "continue", row: "top" }]);
    expect(g.shell.suspended("probe")).toBe(true);
    expect(g.cues).toEqual([{ cue: { kind: "stop" }, atMs: 131 }]);
    // The session time stands where the ring found it.
    const resumed = flowRig(() => g.shell.resume(g.fixture.module));
    resumed.press("up");
    expect(g.fixture.calls.slice(-2)).toEqual([
      { call: "keyDown", key: "up", at: 130 },
      { call: "keyUp", key: "up", at: 130 },
    ]);
  });

  it("an alert falling due suspends the game", () => {
    const g = interruptible();
    g.advance(40);
    g.raise();
    g.advance(1);
    expect(g.flow.exits.map((exit) => exit.options)).toEqual([{ select: "continue", row: "top" }]);
    expect(g.shell.suspended("probe")).toBe(true);
  });

  it("quits a game that does not suspend", () => {
    const g = interruptible(fixtureGame(PLAIN_MANIFEST));
    g.advance(40);
    g.raise();
    g.advance(1);
    expect(g.flow.exits.map((exit) => exit.options)).toEqual([undefined]);
    expect(g.shell.suspended("plain")).toBe(false);
  });

  it("Continue without a suspended game is a bug, and says so", () => {
    const g = interruptible();
    expect(() => g.shell.resume(fixtureGame(PLAIN_MANIFEST).module)).toThrow(
      'Continue without a suspended game of "plain".',
    );
  });
});

describe("the end of a game (D5)", () => {
  /** The LCD of `widget`'s flow after `ms`. */
  const widgetAt = (root: Parameters<typeof flowRig>[0], ms: number): number[] => {
    const flow = flowRig(root);
    flow.advance(ms);
    return Array.from(flow.frame());
  };

  it("a score beating the top score is written, cued and shown with the fireworks", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(250);
    g.rig.hold("3");
    g.rig.hold("6");
    const at = g.rig.now;
    expect(g.record()).toEqual({ version: 1, games: { probe: { topScore: 3 } } });
    expect(g.spy.disposed).toBe(1);
    // The game's tune stops before the top score's.
    expect(g.cues.slice(-2)).toEqual([
      { cue: { kind: "stop" }, atMs: at },
      { cue: { kind: "top-score" }, atMs: at },
    ]);
    const fireworks = () =>
      gameOver({ ending: { kind: "top-score", score: "3" }, select: "new-game" });
    expect(g.pixels()).toEqual(widgetAt(fireworks, 0));
    for (const ms of [400, 1500, 3000]) {
      g.rig.advance(ms - (g.rig.now - at));
      expect(g.pixels(), `${ms} ms`).toEqual(widgetAt(fireworks, ms));
    }
    g.rig.advance(20_000);
    expectNewGameOnTop(g.rig);
    expect(g.fixture.calls.at(-1)).toEqual({ call: "keyDown", key: "6", at: 250 });
  });

  it("any other score shows `Your score:` and leaves the top score", () => {
    const storage = createMemoryStorage();
    storage.setItem(KEY, JSON.stringify({ version: 1, games: { probe: { topScore: 45 } } }));
    const g = gameRig({ storage });
    g.open();
    g.rig.advance(10);
    g.rig.hold("7");
    const at = g.rig.now;
    expect(g.cues).toEqual([{ cue: { kind: "stop" }, atMs: at }]);
    const score = () => gameOver({ ending: { kind: "score", score: "45" }, select: "new-game" });
    expect(g.pixels()).toEqual(widgetAt(score, 0));
    g.rig.advance(1000);
    expect(g.pixels()).toEqual(widgetAt(score, 1000));
    expect(g.record()).toEqual({ version: 1, games: { probe: { topScore: 45 } } });
    // Navi skips to the menu at once.
    g.rig.release("7");
    g.rig.press("navi");
    expectNewGameOnTop(g.rig);
  });

  it("the game-over screens return to New game on the top row from further down the menu", () => {
    const g = gameRig();
    g.open("Sleepy game");
    g.rig.press("*" as PhoneKey);
    g.rig.advance(20_000);
    expectNewGameOnTop(g.rig);
    expect(g.record()).toEqual({ version: 1, games: { probe: { topScore: 5 } } });
  });

  it("returns straight to the menu from a game without scores, and from an over() with none", () => {
    const plain = gameRig({ fixture: fixtureGame(PLAIN_MANIFEST) });
    plain.open();
    plain.rig.advance(30);
    plain.rig.hold("6");
    expect(plain.rig.phone.path).toBe("menu/games/plain");
    expect(menu(plain.rig).selected).toBe(0);
    expect(plain.record()).toBeNull();
    expect(plain.spy.disposed).toBe(1);

    const g = gameRig();
    g.open("Sleepy game");
    g.rig.hold("#" as PhoneKey);
    expectNewGameOnTop(g.rig);
    expect(g.record()).toBeNull();
  });

  it("a failed game shows `Game` / `error` in the error note's timeline, then New game", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(120);
    g.rig.hold("3");
    g.rig.hold("8");
    const at = g.rig.now;
    expect(g.spy.disposed).toBe(1);
    expect(g.cues.at(-1)).toEqual({ cue: { kind: "stop" }, atMs: at });
    expect(GAME_ERROR_LINES).toEqual(["Game", "error"]);
    const timeline = timelineById("4-7-1", "Not allowed");
    const error = () => note({ lines: GAME_ERROR_LINES, timeline });
    expect(g.pixels()).toEqual(widgetAt(error, 0));
    g.rig.release("8");
    g.rig.release("3");
    g.rig.advance(timeline.timeline.durationMs - 1);
    expect(g.rig.phone.path).toBe("menu/games/probe/new-game");
    expect(g.pixels()).toEqual(widgetAt(error, timeline.timeline.durationMs - 1));
    g.rig.advance(1);
    expectNewGameOnTop(g.rig);
    expect(g.fixture.calls.length).toBe(4);
  });

  it("shows `Game error` for a module that cannot start a session", () => {
    const fixture = fixtureGame();
    const broken: GameModule = {
      manifest: fixture.module.manifest,
      start() {
        throw new Error("no worker");
      },
    };
    const rig = createRig({ carrier: "Orange F", boot: "skip", games: [broken] });
    rig.press("power", 1000);
    rig.advance(1000);
    rig.phone.navigate("menu/games/probe");
    rig.press("navi");
    rig.advance(1);
    const timeline = timelineById("4-7-1", "Not allowed");
    const flow = flowRig(() => note({ lines: GAME_ERROR_LINES, timeline }));
    expect(Array.from(rig.paint().pixels)).toEqual(Array.from(flow.frame()));
    rig.advance(5000);
    expectNewGameOnTop(rig);
  });
});

describe("effects (D9, D10)", () => {
  it("stamps a key's effects with the kernel time of the key", () => {
    const g = gameRig();
    g.open("Sleepy game");
    g.rig.advance(33);
    g.rig.hold("1");
    const eat = g.rig.now;
    g.rig.advance(50);
    g.rig.hold("2");
    g.rig.hold("3");
    g.rig.hold("4");
    expect(g.cues).toEqual([
      { cue: { kind: "eat" }, atMs: eat },
      { cue: { kind: "crash" }, atMs: eat + 50 },
      { cue: { kind: "notes", notes: PROBE_TUNE }, atMs: eat + 50 },
      { cue: { kind: "vibrate", ms: PROBE_VIBRATE_MS }, atMs: eat + 50 },
    ]);
  });

  it("stamps a wake's effects with the kernel time the wake stands for, inside a long tick", () => {
    const storage = createMemoryStorage();
    storage.setItem(
      KEY,
      JSON.stringify({ version: 1, games: { probe: { choices: { mazes: 1 } } } }),
    );
    const g = gameRig({ storage });
    const opened = g.open();
    g.rig.advance(250, 250);
    expect(g.cues).toEqual([
      { cue: { kind: "eat" }, atMs: opened },
      { cue: { kind: "eat" }, atMs: opened + 100 },
      { cue: { kind: "eat" }, atMs: opened + 200 },
    ]);
  });

  it("writes a save to the record at once", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(250);
    g.rig.hold("5");
    expect(g.record()).toEqual({ version: 1, games: { probe: { data: "Aw==" } } });
    // The next New game starts from the saved bytes.
    g.rig.release("5");
    g.rig.press("navi");
    g.open("New game");
    expect(Array.from(g.fixture.starts[1]!.storage)).toEqual([3]);
  });

  const WARNING_TONES = "tones/warning-tones";
  const VIBRATING_ALERT = "tones/vibrating-alert";
  const SOUNDS = "games/settings/sounds";
  const SHAKES = "games/settings/shakes";
  const OFF = { [WARNING_TONES]: 1, [VIBRATING_ALERT]: 1, [SOUNDS]: 0, [SHAKES]: 0 } as const;

  /** A phone with the real sounder in the factory state with `choices`, in a sleeping game. */
  const sounding = (choices: SettingChoices = {}) => {
    const g = gameRig({ storage: soundStorage("factory", choices), sounder: true });
    g.open("Sleepy game");
    g.rig.advance(1000);
    return g;
  };
  /** The game's tune on the buzzer, among the keys' beeps. */
  const tune = (sounds: readonly StockSoundEvent[]) =>
    sounds.filter(
      (event) => event.output === "buzzer" && PROBE_TUNE.some((each) => each.hz === event.hz),
    );
  const vibrator = (sounds: readonly StockSoundEvent[]) =>
    sounds.filter((event) => event.output === "vibrator");

  it("plays a game's notes on the buzzer at the game volume, each for its ms", () => {
    const g = sounding();
    g.rig.hold("3");
    const at = g.rig.now;
    g.rig.advance(5000);
    expect(tune(g.rig.sounds)).toEqual([
      { output: "buzzer", atMs: at, hz: 440, volume: GAME_NOTE_VOLUME },
      { output: "buzzer", atMs: at + 2000, hz: 880, volume: GAME_NOTE_VOLUME },
    ]);
    expect(g.rig.sounds.at(-1)).toEqual({ output: "buzzer", atMs: at + 4000, hz: null });
  });

  it("gates the sounds by Warning tones and Games › Settings › Sounds", () => {
    for (const key of [WARNING_TONES, SOUNDS] as const) {
      const g = sounding({ [key]: OFF[key] });
      const before = g.rig.sounds.length;
      for (const digit of ["1", "2", "3"] as const) {
        g.rig.press(digit);
        g.rig.advance(1000);
      }
      g.rig.advance(5000);
      // Only the keys' own beeps, if any: nothing of the game's.
      expect(tune(g.rig.sounds), key).toEqual([]);
      expect(
        g.rig.sounds
          .slice(before)
          .filter((event) => event.output === "buzzer" && event.hz === 2636.9),
        key,
      ).toEqual([]);
    }
  });

  it("runs the vibrator for a vibration's ms, gated by Shakes and Vibrating alert", () => {
    const g = sounding();
    g.rig.hold("4");
    const at = g.rig.now;
    g.rig.advance(1000);
    expect(vibrator(g.rig.sounds)).toEqual([
      { output: "vibrator", atMs: at, on: true },
      { output: "vibrator", atMs: at + PROBE_VIBRATE_MS, on: false },
    ]);
    for (const key of [SHAKES, VIBRATING_ALERT] as const) {
      const off = sounding({ [key]: OFF[key] });
      off.rig.hold("4");
      off.rig.advance(1000);
      expect(vibrator(off.rig.sounds), key).toEqual([]);
    }
  });

  it("stops a long tune and a vibration when the game suspends", () => {
    const g = sounding();
    g.rig.hold("3");
    g.rig.hold("4");
    g.rig.advance(100);
    g.rig.hold("navi");
    const at = g.rig.now;
    g.rig.release("navi");
    g.rig.advance(6000);
    expect(tune(g.rig.sounds)).toHaveLength(1);
    expect(g.rig.sounds).toContainEqual({ output: "buzzer", atMs: at, hz: null });
    expect(vibrator(g.rig.sounds).at(-1)).toEqual({ output: "vibrator", atMs: at, on: false });
  });

  it("stops a long tune when the game ends", () => {
    const g = sounding();
    g.rig.hold("3");
    g.rig.advance(100);
    // 7 ends the game on the top score it started with: no fireworks tune follows.
    g.rig.hold("7");
    const at = g.rig.now;
    g.rig.advance(6000);
    expect(tune(g.rig.sounds)).toHaveLength(1);
    expect(g.rig.sounds).toContainEqual({ output: "buzzer", atMs: at, hz: null });
  });
});

describe("a session whose answers arrive late (D6, D8)", () => {
  /**
   * `module` as a remote session: the frame, the wake and the effects of each call arrive only
   * when the test lets them, and no wake is known while an advance is unanswered.
   */
  function late(module: GameModule) {
    const remote = {
      advances: [] as number[],
      /** The worker's answers so far reach the host. */
      arrive(): void {},
      /** The watchdog trips. */
      fail(): void {},
      module: undefined as unknown as GameModule,
    };
    remote.module = {
      manifest: module.manifest,
      start(start, fonts) {
        const session = module.start(start, fonts);
        let shown: Uint8Array | undefined;
        let wake: number | null = null;
        let inFlight = false;
        let failure: string | undefined;
        let effects: GameEffect[] = [];
        remote.arrive = () => {
          shown = session.frame();
          wake = session.wake();
          effects.push(...session.drain());
          inFlight = false;
        };
        remote.fail = () => {
          failure = "watchdog";
        };
        const made: GameSession = {
          keyDown: (key, at) => session.keyDown(key, at),
          keyUp: (key, at) => session.keyUp(key, at),
          advance(at) {
            remote.advances.push(at);
            inFlight = true;
            session.advance(at);
          },
          wake: () => (inFlight || failure !== undefined ? null : wake),
          frame: () => shown,
          drain() {
            const drained = effects;
            effects = [];
            return drained;
          },
          get failure() {
            return failure;
          },
          dispose: () => session.dispose(),
        };
        return made;
      },
    };
    return remote;
  }

  function lateRig() {
    const storage = createMemoryStorage();
    storage.setItem(
      KEY,
      JSON.stringify({ version: 1, games: { probe: { choices: { mazes: 1 } } } }),
    );
    const fixture = fixtureGame();
    const remote = late(fixture.module);
    const cues: StampedCue[] = [];
    const rig = createRig(
      { carrier: "Orange F", boot: "skip", storage, games: [remote.module] },
      { seed: SEED, cues: { cue: (cue, atMs) => void cues.push({ cue, atMs }) } },
    );
    rig.press("power", 1000);
    rig.advance(1000);
    rig.phone.navigate("menu/games/probe");
    rig.advance(100);
    return { rig, remote, fixture, cues, pixels: () => Array.from(rig.paint().pixels) };
  }

  it("keeps the game menu on the LCD until the first frame arrives", () => {
    const g = lateRig();
    const before = g.pixels();
    g.rig.press("navi");
    expect(g.rig.phone.path).toBe("menu/games/probe/new-game");
    expect(g.pixels()).toEqual(before);
    g.rig.advance(40);
    expect(g.pixels()).toEqual(before);
    g.remote.arrive();
    g.rig.advance(1);
    expect(g.pixels()).toEqual(frame(1));
  });

  it("sends advance only at the wake it knows, one at a time", () => {
    const g = lateRig();
    g.rig.press("navi");
    // No wake is known before the first answer: nothing is sent.
    g.rig.advance(150);
    expect(g.remote.advances).toEqual([]);
    g.remote.arrive();
    g.rig.advance(1);
    expect(g.remote.advances).toEqual([151]);
    // Unanswered, it is the only one, however long the answer takes.
    g.rig.advance(400);
    expect(g.remote.advances).toEqual([151]);
    expect(g.pixels()).toEqual(frame(1));
    g.remote.arrive();
    g.rig.advance(1);
    expect(g.pixels()).toEqual(frame(2));
    // The game still ran its wake at 100: the next is due at 200, long past.
    expect(g.fixture.calls.map((call) => call.at)).toEqual([0, 100, 200, 300, 400, 500]);
    expect(g.remote.advances).toEqual([151, 552]);
  });

  it("plays effects that arrive late when they arrive", () => {
    const g = lateRig();
    g.rig.press("navi");
    const opened = g.rig.now;
    g.rig.advance(30);
    expect(g.cues).toEqual([]);
    g.remote.arrive();
    g.rig.advance(1);
    // The start's `eat` was made at session 0; it plays now, not in the past.
    expect(g.cues).toEqual([{ cue: { kind: "eat" }, atMs: opened + 30 }]);
  });

  it("ends on `Game error` when the session fails", () => {
    const g = lateRig();
    g.rig.press("navi");
    g.remote.arrive();
    g.rig.advance(60);
    g.remote.fail();
    g.rig.advance(1);
    const timeline = timelineById("4-7-1", "Not allowed");
    const flow = flowRig(() => note({ lines: GAME_ERROR_LINES, timeline }));
    expect(g.pixels()).toEqual(Array.from(flow.frame()));
    g.rig.advance(5000);
    expectNewGameOnTop(g.rig);
  });
});

describe("the SDK's conformance game on the phone (D11)", () => {
  const replay = parseReplay(CONFORMANCE_REPLAY, "CONFORMANCE_REPLAY");
  // The script's value is its factory: evaluated here as a sandbox would, in this realm.
  // oxlint-disable-next-line no-eval
  const factory = (0, eval)(CONFORMANCE_JS) as GameFactory;
  const forms: Record<string, GameDefinition> = {
    "user JS": factory(sdk),
    Wasm: wasmGame(CONFORMANCE_MANIFEST, CONFORMANCE_WASM),
  };

  it("passes the stock phone's validation", () => {
    expect(validateStockGame(CONFORMANCE_MANIFEST)).toEqual([]);
  });

  for (const [form, definition] of Object.entries(forms)) {
    it(`plays its replay as ${form}: the same frames, effects, save and score`, () => {
      const { start } = replay;
      const storage = createMemoryStorage();
      storage.setItem(
        KEY,
        JSON.stringify({
          version: 1,
          games: {
            conformance: {
              topScore: start.topScore,
              level: start.level,
              choices: start.choices,
              data: encodeBase64(start.storage),
            },
          },
        }),
      );
      const cues: StampedCue[] = [];
      const rig = createRig(
        { carrier: "Orange F", boot: "skip", storage, games: [localGame(definition)] },
        { seed: start.seed, cues: { cue: (cue, atMs) => void cues.push({ cue, atMs }) } },
      );
      rig.press("power", 1000);
      rig.advance(1000);
      rig.phone.navigate("menu/games/conformance");
      expect(menu(rig).items).toEqual([
        "New game",
        "Quick game",
        "Level",
        "Step",
        "Top score",
        "Instructions",
      ]);
      rig.press("down");
      rig.press("navi");
      expect(rig.phone.path).toBe("menu/games/conformance/quick");
      const opened = rig.now;
      const over = replay.effects.find((effect) => effect.kind === "over")!;

      // The keys at their session ms, and the LCD at each of the replay's frames before the end.
      const steps = [
        ...replay.frames
          .filter((each) => each.at < over.at)
          .map((each) => ({ at: each.at, frame: each.frame, key: undefined })),
        ...replay.input.map((key) => ({ at: key.at, frame: undefined, key })),
      ].sort((a, b) => a.at - b.at || Number(a.key === undefined) - Number(b.key === undefined));
      for (const step of steps) {
        rig.advance(opened + step.at - rig.now);
        if (step.key !== undefined) {
          if (step.key.down) rig.hold(step.key.key);
          else rig.release(step.key.key);
        } else {
          expect(Array.from(rig.paint().pixels), `the frame at ${step.at} ms`).toEqual(
            Array.from(unpackFrame(step.frame)),
          );
        }
      }
      rig.advance(opened + over.at - rig.now);

      const expected: StampedCue[] = replay.effects.flatMap((effect): StampedCue[] => {
        const atMs = opened + effect.at;
        if (effect.kind === "vibrate") return [{ cue: { kind: "vibrate", ms: effect.ms }, atMs }];
        if (effect.kind !== "sound") return [];
        return typeof effect.sound === "string"
          ? [{ cue: { kind: effect.sound }, atMs }]
          : [{ cue: { kind: "notes", notes: [...effect.sound.notes] }, atMs }];
      });
      // The score beats the start's top score: the game's sounds stop, then the fireworks' tune.
      expect(over.kind === "over" && over.score).toBeGreaterThan(start.topScore);
      expect(cues).toEqual([
        ...expected,
        { cue: { kind: "stop" }, atMs: opened + over.at },
        { cue: { kind: "top-score" }, atMs: opened + over.at },
      ]);
      const save = replay.effects.filter((effect) => effect.kind === "save").at(-1)!;
      expect(JSON.parse(storage.getItem(KEY)!)).toEqual({
        version: 1,
        games: {
          conformance: {
            topScore: over.kind === "over" ? over.score : undefined,
            level: start.level,
            choices: start.choices,
            data: save.kind === "save" ? encodeBase64(save.bytes) : undefined,
          },
        },
      });
      rig.advance(20_000);
      expectNewGameOnTop(rig, "menu/games/conformance");
    });
  }
});

describe("StockPhoneConfig.games", () => {
  it("is the stock phone without games", () => {
    const rig = createRig({ carrier: "Orange F", boot: "skip" });
    rig.press("power", 1000);
    rig.phone.navigate("menu/games");
    expect(menu(rig).items).toEqual([
      "Snake II",
      "Space impact",
      "Bantumi",
      "Pairs II",
      "Settings",
    ]);
  });

  it("lists the games after Pairs II in the order given", () => {
    const g = gameRig({ others: [fixtureGame(PLAIN_MANIFEST).module] });
    g.rig.phone.navigate("menu/games");
    expect(menu(g.rig).items).toEqual([
      "Snake II",
      "Space impact",
      "Bantumi",
      "Pairs II",
      "Probe",
      "Plain",
      "Settings",
    ]);
    expect(menu(g.rig).itemOrders).toBeUndefined();
  });

  it("throws on a game the phone cannot show, naming it", () => {
    const config = { carrier: "Orange F" };
    const bad = fixtureGame({ ...PROBE_MANIFEST, name: "Pr☃be" }).module;
    expect(() => createStockPhone({ ...config, games: [bad] })).toThrow(
      'Game "probe": name "Pr☃be" has characters the stock small font lacks: "☃".',
    );
    const probe = fixtureGame().module;
    expect(() => createStockPhone({ ...config, games: [probe, fixtureGame().module] })).toThrow(
      'Game "probe": its id is given twice.',
    );
    expect(() =>
      createStockPhone({
        ...config,
        games: [fixtureGame({ ...PROBE_MANIFEST, id: "snake" }).module],
      }),
    ).toThrow('Game "snake": id is a stock Games entry\'s');
  });

  it("seeds New game from the clock's minutes of the day and the kernel time", () => {
    const g = gameRig({
      seed: null,
      config: { clock: () => "10:10", date: () => "13.10.2026" },
    });
    const opened = g.open();
    expect(g.fixture.starts[0]!.seed).toBe(mixSeed(10 * 60 + 10, opened));
    g.rig.advance(500);
    g.rig.press("navi");
    const again = g.open("New game");
    expect(again).toBeGreaterThan(opened);
    expect(g.fixture.starts[1]!.seed).toBe(mixSeed(10 * 60 + 10, again));
    expect(g.fixture.starts[1]!.seed).not.toBe(g.fixture.starts[0]!.seed);
  });

  it("seeds from the kernel time alone without a clock", () => {
    const g = gameRig({ seed: null });
    const opened = g.open();
    expect(g.fixture.starts[0]!.seed).toBe(mixSeed(0, opened));
  });

  it("keeps a game's values across phones over the same storage", () => {
    const first = gameRig();
    first.open("Sleepy game");
    first.rig.press("*" as PhoneKey);
    const second = gameRig({ storage: first.storage });
    second.open("Top score");
    second.rig.advance(100);
    second.rig.press("c");
    second.open("Sleepy game");
    expect(second.fixture.starts[0]!.topScore).toBe(5);
  });
});

describe("StockPhone.addGames", () => {
  /** A phone created without games, at the Games level. */
  function bare(): Rig {
    const rig = createRig({ carrier: "Orange F", boot: "skip" }, { seed: SEED });
    rig.press("power", 1000);
    rig.advance(1000);
    rig.phone.navigate("menu/games");
    rig.advance(100);
    return rig;
  }

  it("lists games added to a running phone on the screen it shows, numbered as if given at creation", () => {
    const rig = bare();
    rig.press("up");
    expect(menu(rig).items[menu(rig).selected]).toBe("Settings");

    rig.phone.addGames([fixtureGame().module]);
    expect(menu(rig).items).toEqual([
      "Snake II",
      "Space impact",
      "Bantumi",
      "Pairs II",
      "Probe",
      "Settings",
    ]);
    expect(menu(rig).items[menu(rig).selected]).toBe("Settings");

    rig.phone.addGames([fixtureGame(PLAIN_MANIFEST).module]);
    expect(menu(rig).items.slice(4)).toEqual(["Probe", "Plain", "Settings"]);
    expect(menu(rig).itemOrders).toBeUndefined();
    rig.phone.navigate("menu/games/plain");
    rig.advance(1000);
    expect(rig.phone.path).toBe("menu/games/plain");
  });

  it("plays an added game, and keeps a game in play when another is added", () => {
    const g = gameRig();
    g.open();
    g.rig.advance(250);
    const before = g.fixture.calls.length;

    g.rig.phone.addGames([fixtureGame(PLAIN_MANIFEST).module]);
    g.rig.advance(250);

    expect(g.fixture.starts).toHaveLength(1);
    expect(g.spy.disposed).toBe(0);
    expect(g.fixture.calls.length).toBeGreaterThan(before);
    expect(g.rig.phone.path).toBe("menu/games/probe/new-game");
    g.rig.press("navi");
    expect(g.rig.phone.path).toBe("menu/games/probe");
    expect(menu(g.rig).items[0]).toBe("Continue");
    g.rig.press("c");
    expect(menu(g.rig).items.slice(4)).toEqual(["Probe", "Plain", "Settings"]);
  });

  it("refuses what the phone could not take at creation, and changes nothing", () => {
    const rig = bare();
    rig.phone.addGames([fixtureGame().module]);
    const before = menu(rig).items;
    expect(() =>
      rig.phone.addGames([fixtureGame({ ...PLAIN_MANIFEST, name: "Pl☃in" }).module]),
    ).toThrow('Game "plain": name "Pl☃in" has characters the stock small font lacks: "☃".');
    expect(() => rig.phone.addGames([fixtureGame().module])).toThrow(
      'Game "probe": its id is given twice.',
    );
    expect(menu(rig).items).toEqual(before);
  });
});
