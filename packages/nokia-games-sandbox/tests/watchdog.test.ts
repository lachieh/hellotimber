import { afterEach, describe, expect, it } from "vite-plus/test";
import { gamePackage, scriptPackage, startInWorker } from "./support/hostile";
import { closeNodeWorkers } from "./support/node-worker";

afterEach(closeNodeWorkers);

const WATCHDOG_MS = 300;
/** The plan's bound: the worker is gone within the watchdog and 100 ms more. */
const SLACK_MS = 100;

/** Runs `stick` on a session that has started, and times how long the stuck worker lasted. */
async function stuck(
  instance: string,
  stick: (session: ReturnType<typeof startInWorker>["session"]) => void,
) {
  const { session, exited } = startInWorker(gamePackage(instance), { watchdogMs: WATCHDOG_MS });
  await session.settled();
  expect(session.failure).toBeUndefined();
  const sent = performance.now();
  stick(session);
  await session.settled();
  const failed = performance.now() - sent;
  await exited;
  return { session, failed, ended: performance.now() - sent };
}

describe("the watchdog over a real worker", () => {
  it("ends a game that loops forever in update", async () => {
    const { session, failed, ended } = await stuck(
      `{ update(now) { if (now > 0) for (;;) {} return 100; }, draw() {} }`,
      (playing) => playing.advance(100),
    );
    expect(session.failure).toBe("watchdog");
    expect(failed).toBeGreaterThanOrEqual(WATCHDOG_MS - 1);
    expect(ended).toBeLessThan(WATCHDOG_MS + SLACK_MS);
    expect(session.wake()).toBeNull();
  });

  it("ends a game that loops forever in keyDown", async () => {
    const { session, ended } = await stuck(
      `{ update() { return null; }, keyDown() { for (;;) {} }, draw() {} }`,
      (playing) => playing.keyDown("5", 40),
    );
    expect(session.failure).toBe("watchdog");
    expect(ended).toBeLessThan(WATCHDOG_MS + SLACK_MS);
  });

  it("ends a game that loops forever in draw, at its start", async () => {
    const { session, exited } = startInWorker(
      gamePackage(`{ update() { return null; }, draw() { for (;;) {} } }`),
      { watchdogMs: WATCHDOG_MS },
    );
    await session.settled();
    await exited;
    expect(session.failure).toBe("watchdog");
    expect(session.frame()).toBeUndefined();
  });

  it("ends a script that loops forever while it loads, on the load watchdog", async () => {
    const sent = performance.now();
    const { session, exited } = startInWorker(scriptPackage("for (;;) {}"), {
      loadWatchdogMs: WATCHDOG_MS,
      watchdogMs: 60_000,
    });
    await session.settled();
    await exited;
    expect(session.failure).toBe("watchdog");
    expect(performance.now() - sent).toBeLessThan(WATCHDOG_MS + SLACK_MS);
  });

  it("leaves a game alone that answers in time", async () => {
    const { session } = startInWorker(
      gamePackage(`{
        update(now) {
          // Busy for a while, but well inside the watchdog.
          let spin = 0;
          for (let i = 0; i < 2e6; i++) spin += i % 7;
          say(ctx, "at " + now);
          return 50;
        },
        draw() {},
      }`),
      { watchdogMs: WATCHDOG_MS },
    );
    await session.settled();
    session.advance(50);
    await session.settled();
    expect(session.failure).toBeUndefined();
    expect(session.wake()).toBe(100);
    session.dispose();
  });
});
