import { describe, expect, it } from "vite-plus/test";
import { BUILT, GAME_STATE, startDoom, suiteName, ticMs, UNIT, type Doom } from "./support/doom.ts";

/** The engine's `playerstate`. */
const DEAD = 1;
/** E1M1's player start. */
const E1M1_START = { x: 1056 * UNIT, y: -3616 * UNIT };

/**
 * Leaves the map at `at` by its exit (or its secret one) and taps fire every half second, as a
 * player skips the intermission, until the next map has started. Returns the time reached.
 */
function nextMap(doom: Doom, at: number, secret = false): number {
  doom.run(at);
  doom.debug.debug_exit(secret ? 1 : 0);
  doom.run(at + 100);
  expect(doom.state("gameState")).toBe(GAME_STATE.intermission);
  let now = at + 500;
  for (; doom.state("gameState") !== GAME_STATE.level; now += 500) {
    if (now > at + 60_000) throw new Error("the intermission did not end");
    doom.tap("5", now);
    doom.run(now + 400);
  }
  return now;
}

describe.skipIf(!BUILT)(suiteName("the start"), () => {
  it("takes the skill from the level", () => {
    // The engine's skills count from 0.
    expect([1, 2, 3, 4, 5].map((level) => startDoom({ level }).state("skill"))).toEqual([
      0, 1, 2, 3, 4,
    ]);
  });

  it("puts more monsters on E1M1 at a higher skill", () => {
    const monsters = [1, 3, 4].map((level) => startDoom({ level }).state("monsters"));
    expect(monsters[0]).toBeLessThan(monsters[1]!);
    expect(monsters[1]).toBeLessThan(monsters[2]!);
  });

  it("takes the map from the Map choice, E1M1 when nothing is stored", () => {
    expect(startDoom().state("map")).toBe(1);
    for (let option = 0; option < 9; option++) {
      const doom = startDoom({ choices: { map: option } });
      expect(doom.state("map")).toBe(option + 1);
      expect(doom.state("gameState")).toBe(GAME_STATE.level);
      doom.run(1000);
    }
  });

  it("starts another map somewhere else, with another view", () => {
    const first = startDoom();
    const fifth = startDoom({ choices: { map: 4 } });
    expect({ x: first.state("x"), y: first.state("y") }).toEqual(E1M1_START);
    expect({ x: fifth.state("x"), y: fifth.state("y") }).not.toEqual(E1M1_START);
    expect(fifth.session.frame()).not.toEqual(first.session.frame());
  });
});

describe.skipIf(!BUILT)(suiteName("a death"), () => {
  it("ends the session 2000 ms later, with the kills as the score", () => {
    const doom = startDoom();
    doom.run(1000);
    const killed = doom.debug.debug_massacre();
    expect(killed).toBe(doom.state("monsters"));
    doom.run(3000);
    doom.debug.debug_hurt(1000);
    expect(doom.state("playerState")).toBe(DEAD);

    // The death is seen in the next tic, 106 (3029 ms), and the view stays for 70 tics more.
    const seen = ticMs(106);
    doom.run(seen + 1999);
    expect(doom.over()).toBeUndefined();
    expect(doom.session.wake()).toBe(seen + 2000);
    doom.run(seen + 2000);
    expect(doom.over()).toEqual({ kind: "over", at: seen + 2000, score: killed });
    expect(doom.session.wake()).toBeNull();
  });

  it("shows the death view until then: the camera sinks and the frames change", () => {
    const doom = startDoom();
    doom.run(3000);
    doom.debug.debug_hurt(1000);
    doom.run(3100);
    const fallen = doom.session.frame();
    doom.run(4500);
    expect(doom.state("gameState")).toBe(GAME_STATE.level);
    expect(doom.session.frame()).not.toEqual(fallen);
  });

  it("is final: use does not restart the map, held or pressed, and no key acts", () => {
    const doom = startDoom();
    doom.down("0", 2900);
    doom.run(3000);
    doom.debug.debug_hurt(1000);
    doom.run(3200);
    doom.up("0", 3200);
    doom.tap("0", 3500);
    doom.tap("*", 3600);
    doom.down("2", 3700);
    doom.run(4900);
    expect(doom.state("playerState")).toBe(DEAD);
    expect(doom.state("health")).toBeLessThanOrEqual(0);
    expect(doom.state("automap")).toBe(0);
    expect(doom.over()).toBeUndefined();
    doom.run(ticMs(106) + 2000);
    expect(doom.over()).toMatchObject({ at: ticMs(106) + 2000, score: 0 });
  });

  it("closes the automap, so the death view is seen", () => {
    const doom = startDoom();
    doom.tap("*", 1000);
    doom.run(2000);
    expect(doom.state("automap")).toBe(1);
    doom.debug.debug_hurt(1000);
    doom.run(2100);
    expect(doom.state("automap")).toBe(0);
  });

  it("is not caused by damage the player survives", () => {
    const doom = startDoom();
    doom.run(1000);
    doom.debug.debug_hurt(40);
    doom.run(6000);
    expect(doom.state("health")).toBe(60);
    expect(doom.over()).toBeUndefined();
  });
});

describe.skipIf(!BUILT)(suiteName("the end of a map"), () => {
  it("runs the intermission, which waits for fire or use as in Doom", () => {
    const doom = startDoom();
    doom.run(1500);
    doom.debug.debug_exit(0);
    doom.run(12_000);
    expect(doom.state("gameState")).toBe(GAME_STATE.intermission);
    expect(doom.state("map")).toBe(1);
    doom.tap("0", 12_000);
    doom.run(20_000);
    expect(doom.state("gameState")).toBe(GAME_STATE.level);
    expect(doom.state("map")).toBe(2);
    expect(doom.over()).toBeUndefined();
  });

  it("goes on to the next map keeping the kills: the score is the run's", () => {
    const doom = startDoom();
    doom.run(1000);
    const first = doom.debug.debug_massacre();
    const at = nextMap(doom, 1500);
    expect(doom.state("map")).toBe(2);
    expect(doom.debug.debug_kills()).toBe(first);

    const second = doom.debug.debug_massacre();
    expect(second).toBeGreaterThan(0);
    doom.run(at + 500);
    expect(doom.debug.debug_kills()).toBe(first + second);
    doom.debug.debug_hurt(1000);
    doom.run(at + 3000);
    expect(doom.over()?.score).toBe(first + second);
  });

  it("E1M3's secret exit leads to E1M9, and E1M9 to E1M4", () => {
    const doom = startDoom({ choices: { map: 2 } });
    const at = nextMap(doom, 500, true);
    expect(doom.state("map")).toBe(9);
    nextMap(doom, at + 500);
    expect(doom.state("map")).toBe(4);
    expect(doom.over()).toBeUndefined();
  });

  it("E1M3's own exit leads to E1M4", () => {
    const doom = startDoom({ choices: { map: 2 } });
    nextMap(doom, 500);
    expect(doom.state("map")).toBe(4);
  });
});

describe.skipIf(!BUILT)(suiteName("the end of E1M8"), () => {
  /** E1M8 with every monster dead, left at 2000 ms: the finale's text starts in tic 71. */
  function finished(): { doom: Doom; killed: number } {
    const doom = startDoom({ choices: { map: 7 } });
    doom.run(1000);
    const killed = doom.debug.debug_massacre();
    doom.run(2000);
    doom.debug.debug_exit(0);
    doom.run(2100);
    expect(doom.state("gameState")).toBe(GAME_STATE.finale);
    return { doom, killed };
  }

  it("shows the finale's text and then ends the session with the kills", () => {
    const { doom, killed } = finished();
    expect(killed).toBeGreaterThan(0);
    doom.run(30_000);
    expect(doom.over()).toBeUndefined();
    expect(doom.state("gameState")).toBe(GAME_STATE.finale);
    doom.run(120_000);
    expect(doom.over()).toMatchObject({ kind: "over", score: killed });
    expect(doom.session.wake()).toBeNull();
  });

  it("ends at a key, once the text has shown for 2000 ms", () => {
    const { doom, killed } = finished();
    const began = ticMs(71);
    doom.tap("5", began + 1000);
    doom.run(began + 2900);
    expect(doom.over()).toBeUndefined();
    doom.down("2", began + 3000);
    doom.run(began + 3100);
    // In the tic after the key.
    expect(doom.over()).toEqual({ kind: "over", at: ticMs(71 + 106), score: killed });
  });
});
