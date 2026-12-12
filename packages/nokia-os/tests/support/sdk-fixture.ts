// Fixture games for the SDK shell (plan 28 Tasks 7 and 8): two small games built with the SDK.
// `probe` has every menu item, twenty levels, a long instructions page, suspends and keeps a top
// score and saved bytes; `plain` has one play item, no scores and no suspend. Each fixture logs
// the calls its instances get, with their session ms, so a test asserts when the shell called.
import {
  localGame,
  sdk,
  type GameContext,
  type GameDefinition,
  type GameInstance,
  type GameKey,
  type GameManifest,
  type GameModule,
  type GameStart,
  type GameWake,
} from "@heywood.dev/nokia-games-sdk";

/** One call a fixture's instance got. */
export type FixtureCall =
  | { readonly call: "update"; readonly at: number }
  | { readonly call: "keyDown" | "keyUp"; readonly key: GameKey; readonly at: number };

export interface FixtureGame {
  readonly definition: GameDefinition;
  readonly module: GameModule;
  /** Every call into every instance since the fixture was made (or `calls.length = 0`). */
  readonly calls: FixtureCall[];
  /** The `start` of each session, in order. */
  readonly starts: GameStart[];
}

function splashFrame(width: number): string {
  const screen = sdk.createScreen();
  screen.fill(0, 20, width, 8);
  return sdk.encodeFrame(screen);
}

/** Snake II's instructions as one text (`tree/08-games/8-1-6`): it wraps into the stock pages. */
export const SNAKE_INSTRUCTIONS =
  "Make the snake grow longer by directing it to the food. Use the keys 2, 4, 6 and 8. You " +
  "cannot stop the snake or make it go backwards. Try not to hit the walls or the tail.";

/** A second page: two lines broken by `\n`. */
export const BROKEN_PAGE = "Keys:\n5 counts.";

/** The wake period of `probe` in its normal mode, and the notes of its long tune (key 3). */
export const PROBE_PERIOD_MS = 100;
export const PROBE_TUNE = [
  { hz: 440, ms: 2000 },
  { hz: 880, ms: 2000 },
] as const;
export const PROBE_VIBRATE_MS = 300;

export const PROBE_MANIFEST: GameManifest = {
  sdk: 1,
  id: "probe",
  name: "Probe",
  splash: {
    frames: [splashFrame(20), splashFrame(60)],
    steps: [
      { frame: 0, ms: 300 },
      { frame: 1, ms: 200 },
    ],
  },
  menu: [
    { kind: "play", slug: "new-game", label: "New game" },
    { kind: "play", slug: "sleepy", label: "Sleepy game", mode: "sleep" },
    { kind: "level" },
    { kind: "choice", slug: "mazes", label: "Mazes", options: ["No maze", "Maze 1"], initial: 0 },
    { kind: "top-score" },
    { kind: "instructions", pages: [SNAKE_INSTRUCTIONS, BROKEN_PAGE] },
  ],
  level: { max: 20, initial: 3 },
  suspend: true,
  storageBytes: 8,
};

export const PLAIN_MANIFEST: GameManifest = {
  sdk: 1,
  id: "plain",
  name: "Plain",
  splash: { frames: [splashFrame(40)], steps: [{ frame: 0, ms: 250 }] },
  menu: [{ kind: "play", slug: "play", label: "Play" }],
  scores: false,
};

/**
 * The fixtures' game. A bar along the top is as wide as the count of updates, a marker moves
 * with ▲/▼, and each digit does one thing:
 *
 *   1 eat   2 crash   3 the long tune   4 vibrates   5 saves the count's low byte
 *   6 over(count)   7 over(the start's top score)   * over(the top score + 5)   # over()
 *   8 throws   9 asks for a wake in 250 ms   0 sleeps until a key
 *
 * Mode "sleep" never asks for a wake; otherwise an update comes every PROBE_PERIOD_MS. With the
 * choice `mazes` on its second option, every update plays `eat`.
 */
function instance(ctx: GameContext, calls: FixtureCall[]): GameInstance {
  let count = 0;
  let marker = 40;
  const sleepy = ctx.start.mode === "sleep";
  return {
    update(at) {
      calls.push({ call: "update", at });
      count++;
      if (ctx.start.choices.mazes === 1) ctx.sound("eat");
      return sleepy ? null : PROBE_PERIOD_MS;
    },
    keyDown(key, at): GameWake | undefined {
      calls.push({ call: "keyDown", key, at });
      switch (key) {
        case "up":
          marker -= 2;
          return undefined;
        case "down":
          marker += 2;
          return undefined;
        case "1":
          ctx.sound("eat");
          return undefined;
        case "2":
          ctx.sound("crash");
          return undefined;
        case "3":
          ctx.sound({ notes: PROBE_TUNE });
          return undefined;
        case "4":
          ctx.vibrate(PROBE_VIBRATE_MS);
          return undefined;
        case "5":
          ctx.save(new Uint8Array([count & 0xff]));
          return undefined;
        case "6":
          ctx.over(count);
          return undefined;
        case "7":
          ctx.over(ctx.start.topScore);
          return undefined;
        case "*":
          ctx.over(ctx.start.topScore + 5);
          return undefined;
        case "#":
          ctx.over();
          return undefined;
        case "8":
          throw new Error("the fixture's 8");
        case "9":
          return 250;
        case "0":
          return null;
      }
    },
    keyUp(key, at) {
      calls.push({ call: "keyUp", key, at });
      return undefined;
    },
    draw(screen) {
      screen.clear();
      screen.fill(0, 0, Math.min(count, screen.width), 2);
      screen.fill(marker, 20, 4, 4);
    },
  };
}

/** A fresh fixture of `manifest` (default `probe`), with its own call log. */
export function fixtureGame(manifest: GameManifest = PROBE_MANIFEST): FixtureGame {
  const calls: FixtureCall[] = [];
  const starts: GameStart[] = [];
  const definition: GameDefinition = {
    manifest,
    create(ctx) {
      starts.push(ctx.start);
      return instance(ctx, calls);
    },
  };
  return { definition, module: localGame(definition), calls, starts };
}

/** The packed frame the fixtures' game draws after `count` updates with the marker at `marker`. */
export function fixtureFrame(count: number, marker = 40): Uint8Array {
  const screen = sdk.createScreen();
  screen.fill(0, 0, Math.min(count, screen.width), 2);
  screen.fill(marker, 20, 4, 4);
  return screen.pack();
}
