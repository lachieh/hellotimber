import { describe, expect, it } from "vite-plus/test";
import { BUILT, startDoom, suiteName, UNIT, WEAPON, type Doom } from "./support/doom.ts";

// E1M1's start: the player stands at (1056, -3616) and faces north, so forward is +y and the
// player's left is -x.
const START = { x: 1056 * UNIT, y: -3616 * UNIT };
const NORTH = 0x40000000;
/** A step that is no drift: the player runs about 16 units a tic. */
const MOVED = 64 * UNIT;
const STILL = 4 * UNIT;

/** Holds `key` from 1000 ms for `ms`, and lets the player come to rest. */
function held(key: Parameters<Doom["down"]>[0], ms: number): Doom {
  const doom = startDoom();
  doom.down(key, 1000);
  doom.up(key, 1000 + ms);
  doom.run(1000 + ms + 2000);
  return doom;
}

const moved = (doom: Doom): { dx: number; dy: number } => ({
  dx: doom.state("x") - START.x,
  dy: doom.state("y") - START.y,
});
/** The angle turned from north, signed: positive is to the left. */
const turned = (doom: Doom): number => (doom.state("angle") - NORTH) | 0;

describe.skipIf(!BUILT)(suiteName("the keys"), () => {
  it("starts where E1M1 does, facing north with the pistol", () => {
    const doom = startDoom();
    expect(doom.state("x")).toBe(START.x);
    expect(doom.state("y")).toBe(START.y);
    expect(doom.state("angle")).toBe(NORTH);
    expect(doom.state("readyWeapon")).toBe(WEAPON.pistol);
    expect(doom.state("bullets")).toBe(50);
  });

  it("2 walks forward and 8 back", () => {
    const forward = moved(held("2", 500));
    expect(forward.dy).toBeGreaterThan(MOVED);
    expect(Math.abs(forward.dx)).toBeLessThan(STILL);
    const back = moved(held("8", 500));
    expect(back.dy).toBeLessThan(-STILL);
    expect(Math.abs(back.dx)).toBeLessThan(STILL);
  });

  it("4 turns left and 6 right, without moving", () => {
    const left = held("4", 300);
    expect(turned(left)).toBeGreaterThan(0x10000000);
    expect(moved(left)).toEqual({ dx: 0, dy: 0 });
    const right = held("6", 300);
    expect(turned(right)).toBe(-turned(left));
  });

  it("1 sidesteps left and 3 right, without turning", () => {
    // Short, so the start room's walls are not reached.
    const left = held("1", 200);
    expect(moved(left).dx).toBeLessThan(-MOVED);
    expect(Math.abs(moved(left).dy)).toBeLessThan(STILL);
    expect(turned(left)).toBe(0);
    const right = held("3", 200);
    expect(moved(right).dx).toBeGreaterThan(MOVED);
    expect(Math.abs(moved(right).dy)).toBeLessThan(STILL);
    expect(turned(right)).toBe(0);
  });

  it("5 fires: a bullet less, and the shot sounds", () => {
    const doom = startDoom();
    doom.tap("5", 1000);
    doom.run(1500);
    expect(doom.state("bullets")).toBe(49);
    const sounds = doom.effects.filter((effect) => effect.kind === "sound");
    expect(sounds).toHaveLength(1);
    expect(sounds[0]!.at).toBeGreaterThanOrEqual(1000);
    expect(sounds[0]!.at).toBeLessThan(1200);
  });

  it("0 is the engine's use, for as long as it is held", () => {
    const doom = startDoom();
    doom.run(1000);
    expect(doom.state("useDown")).toBe(0);
    doom.down("0", 1000);
    doom.run(1200);
    expect(doom.state("useDown")).toBe(1);
    doom.up("0", 1200);
    doom.run(1400);
    expect(doom.state("useDown")).toBe(0);
  });

  it("* opens the automap and closes it", () => {
    const doom = startDoom();
    doom.tap("*", 1000);
    doom.run(1200);
    expect(doom.state("automap")).toBe(1);
    doom.tap("*", 1500);
    doom.run(1700);
    expect(doom.state("automap")).toBe(0);
  });

  it("# and down take the next weapon, up the previous one", () => {
    // Doom's order: fist, pistol, shotgun. A change takes about half a second.
    const after = (key: "#" | "up" | "down"): number => {
      const doom = startDoom();
      doom.debug.debug_arm();
      doom.tap(key, 1000);
      doom.run(1100);
      const pending = doom.state("pendingWeapon");
      doom.run(2500);
      expect(doom.state("readyWeapon")).toBe(pending);
      expect(doom.state("pendingWeapon")).toBe(WEAPON.none);
      return pending;
    };
    expect(after("#")).toBe(WEAPON.shotgun);
    expect(after("down")).toBe(WEAPON.shotgun);
    expect(after("up")).toBe(WEAPON.fist);
  });

  it("the next weapon after the last is the first", () => {
    const doom = startDoom();
    doom.tap("#", 1000);
    doom.run(2500);
    expect(doom.state("readyWeapon")).toBe(WEAPON.fist);
    doom.tap("#", 2500);
    doom.run(4000);
    expect(doom.state("readyWeapon")).toBe(WEAPON.pistol);
  });

  it("7 and 9 do nothing", () => {
    const idle = startDoom();
    idle.run(2000);
    const doom = startDoom();
    doom.down("7", 500);
    doom.down("9", 600);
    doom.up("7", 1500);
    doom.up("9", 1600);
    doom.run(2000);
    expect(doom.session.frame()).toEqual(idle.session.frame());
    expect(moved(doom)).toEqual({ dx: 0, dy: 0 });
    expect(doom.effects).toEqual([]);
  });
});

describe.skipIf(!BUILT)(suiteName("held keys"), () => {
  it("a key moves the player for as long as it is held, and no longer", () => {
    const short = moved(held("2", 300)).dy;
    const long = moved(held("2", 900)).dy;
    expect(long).toBeGreaterThan(short * 2);

    // At rest two seconds after the key-up, and still there a second later.
    const doom = held("2", 300);
    const rest = doom.state("y");
    doom.run(4300);
    expect(doom.state("y")).toBe(rest);
  });

  it("is always running: half a second covers more than 200 units", () => {
    // At full speed Doom walks 8.3 units a tic and runs 16.7: at most 146 units in half a second
    // of walking.
    const doom = startDoom();
    doom.down("2", 1000);
    doom.run(1300);
    const from = doom.state("y");
    doom.run(1800);
    expect(doom.state("y") - from).toBeGreaterThan(200 * UNIT);
  });

  it("two held keys act together, and each ends at its own key-up", () => {
    const doom = startDoom();
    doom.down("2", 1000);
    doom.down("6", 1000);
    doom.up("6", 1200);
    doom.run(1300);
    const angle = turned(doom);
    const y = doom.state("y");
    expect(angle).toBeLessThan(0);
    expect(y - START.y).toBeGreaterThan(MOVED);
    doom.up("2", 1600);
    doom.run(1700);
    expect(turned(doom)).toBe(angle);
    expect(doom.state("y") - y).toBeGreaterThan(MOVED);
  });

  it("5 held keeps firing", () => {
    const doom = startDoom();
    doom.down("5", 1000);
    doom.run(3000);
    const fired = 50 - doom.state("bullets");
    expect(fired).toBeGreaterThan(3);
    doom.up("5", 3000);
    doom.run(3500);
    const left = doom.state("bullets");
    doom.run(5000);
    expect(doom.state("bullets")).toBe(left);
    // A sound for each shot.
    expect(doom.effects.filter((effect) => effect.kind === "sound")).toHaveLength(50 - left);
  });

  it("a tap is held for a tic, however short: down and up at the same ms still fire", () => {
    const doom = startDoom();
    doom.down("5", 1001);
    doom.up("5", 1001);
    doom.run(1500);
    expect(doom.state("bullets")).toBe(49);
    // And only for that tic: the pistol fires once.
    doom.run(3000);
    expect(doom.state("bullets")).toBe(49);
  });

  it("a tap inside a hold of another key leaves the hold alone", () => {
    const doom = startDoom();
    doom.down("2", 1000);
    doom.down("5", 1500);
    doom.up("5", 1500);
    doom.run(2000);
    const y = doom.state("y");
    doom.run(2500);
    expect(doom.state("bullets")).toBe(49);
    expect(doom.state("y") - y).toBeGreaterThan(MOVED);
  });
});
