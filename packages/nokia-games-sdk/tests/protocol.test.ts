import { MessageChannel, type MessagePort } from "node:worker_threads";
import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  MAX_EFFECTS_PER_REPLY,
  MAX_NOTES_PER_REPLY,
  MAX_SESSION_MS,
  WATCHDOG_MS,
  checkRemoteReplay,
  checkReplay,
  createRandom,
  localGame,
  recordReplay,
  remoteGameModule,
  serveGame,
  type GameDefinition,
  type GameEffect,
  type GameKey,
  type GameManifest,
  type GamePort,
  type GameSession,
  type GameStart,
  type HostMessage,
  type RemoteGameOptions,
  type WorkerMessage,
} from "../src/index";
import {
  COUNTER_MANIFEST,
  FONTS,
  counterGame,
  probeGame,
  startOf,
  type ProbeScript,
} from "./support/counter-game";

/** A reply as the worker wrote it, open to tampering. */
type Reply = Record<string, unknown> & { seq: number; type: string };

interface RigOptions {
  /** The worker's loader (default: it serves `definition`). */
  readonly load?: (pkg: unknown) => GameDefinition;
  /** How many ms each reply takes to reach the host (default 0). */
  readonly delay?: () => number;
  /** Stands between the worker and the host: what to send in place of the `index`-th reply. */
  readonly intercept?: (reply: Reply, index: number) => readonly unknown[];
  readonly manifest?: GameManifest;
  readonly remote?: RemoteGameOptions;
  readonly start?: GameStart;
}

/** A Node port in the port shape (Node's types leave out its `onmessage`). */
function gamePort(port: MessagePort): GamePort {
  const adapted: GamePort = {
    postMessage: (message, transfer) => port.postMessage(message, transfer),
    onmessage: null,
  };
  port.on("message", (data: unknown) => adapted.onmessage?.({ data }));
  return adapted;
}

// A browser's port and a worker fit the port shape as they are: this fails to compile otherwise.
type Fits<Port extends GamePort> = Port;
export type BrowserPorts = [Fits<globalThis.MessagePort>, Fits<Worker>];

const open: (() => void)[] = [];
afterEach(() => {
  for (const close of open.splice(0)) close();
});

/**
 * A host and a worker joined by a `MessageChannel`, on a clock the test moves. Replies wait their
 * delay on that clock and then cross the channel; `tick` returns once everything due has arrived.
 */
function rig(definition: GameDefinition, options: RigOptions = {}) {
  const { port1, port2 } = new MessageChannel();
  let clock = 0;
  let closed = false;
  let terminated = 0;
  let crossing = 0;
  const timers: { at: number; run: (() => void) | undefined }[] = [];
  const held: { at: number; reply: Reply }[] = [];
  const sent: HostMessage[] = [];
  const replies: WorkerMessage[] = [];
  let replyIndex = 0;
  /** Advances in flight, and the most there ever were. */
  let advances = 0;
  let mostAdvances = 0;
  const advanceSeqs = new Set<number>();

  const close = (): void => {
    if (closed) return;
    closed = true;
    port1.close();
    port2.close();
  };
  open.push(close);

  const hostPort: GamePort = {
    postMessage(message) {
      const copy = message as HostMessage;
      sent.push(copy);
      if (copy.type === "advance") {
        advanceSeqs.add(copy.seq);
        mostAdvances = Math.max(mostAdvances, ++advances);
      }
      if (closed) return;
      crossing++;
      port1.postMessage(message);
    },
    onmessage: null,
  };
  const workerPort: GamePort = {
    postMessage(message) {
      const last = held.at(-1)?.at ?? 0;
      // A port delivers in order: a reply never overtakes the one before it.
      held.push({ at: Math.max(last, clock + (options.delay?.() ?? 0)), reply: message as Reply });
    },
    onmessage: null,
  };
  port2.on("message", (data: unknown) => {
    crossing--;
    workerPort.onmessage?.({ data });
  });
  port1.on("message", (data: WorkerMessage) => {
    crossing--;
    replies.push(data);
    if (advanceSeqs.delete(data?.seq)) advances--;
    hostPort.onmessage?.({ data });
  });

  /** Lets every message due by the clock arrive, and what those cause. */
  async function flush(): Promise<void> {
    for (let turns = 0; !closed; turns++) {
      if (turns > 10_000) throw new Error("The channel never went quiet");
      while (held.length > 0 && held[0]!.at <= clock) {
        const { reply } = held.shift()!;
        const out = options.intercept ? options.intercept(reply, replyIndex) : [reply];
        replyIndex++;
        for (const message of out) {
          crossing++;
          port2.postMessage(message);
        }
      }
      if (crossing === 0) return;
      await new Promise((resolve) => setImmediate(resolve));
    }
  }

  async function tick(ms = 0): Promise<void> {
    await flush();
    for (let i = 0; i < ms; i++) {
      clock++;
      for (const timer of timers) {
        if (timer.run && timer.at <= clock) {
          const { run } = timer;
          timer.run = undefined;
          run();
        }
      }
      await flush();
    }
  }

  serveGame(workerPort, options.load ?? (() => definition));
  const module = remoteGameModule(
    options.manifest ?? definition.manifest,
    () => ({
      port: hostPort,
      terminate() {
        terminated++;
        close();
      },
    }),
    {
      setTimer(run, ms) {
        const timer: (typeof timers)[number] = { at: clock + ms, run };
        timers.push(timer);
        return () => {
          timer.run = undefined;
        };
      },
      ...options.remote,
    },
  );
  const session = module.start(options.start ?? startOf(), FONTS);
  return {
    session,
    sent,
    replies,
    tick,
    terminated: () => terminated,
    mostAdvances: () => mostAdvances,
    types: () => sent.map((message) => message.type),
  };
}

function local(definition: GameDefinition, start = startOf()): GameSession {
  return localGame(definition).start(start, FONTS);
}

/** A probe that wakes every `period` ms. */
const beating = (period: number): ProbeScript => ({ update: () => period });

describe("the messages", () => {
  it("loads and starts at once, each message numbered from 0 in protocol 1", async () => {
    const pkg = { any: "thing" };
    let loaded: unknown;
    const { sent, replies, tick } = rig(counterGame, {
      remote: { package: pkg },
      load(given) {
        loaded = given;
        return counterGame;
      },
      start: startOf({ storage: Uint8Array.of(7) }),
    });
    expect(sent).toEqual([
      { v: 1, seq: 0, type: "load", package: pkg },
      { v: 1, seq: 1, type: "start", start: startOf({ storage: Uint8Array.of(7) }), fonts: FONTS },
    ]);
    await tick();
    expect(loaded).toEqual(pkg);
    expect(replies[0]).toEqual({ v: 1, seq: 0, type: "loaded", manifest: COUNTER_MANIFEST });
    expect(replies[1]).toMatchObject({ v: 1, seq: 1, type: "done", wake: 130, effects: [] });
  });

  it("sends keys and due wakes with the session ms, and nothing else", async () => {
    const probe = probeGame({
      update: (now) => (now === 0 ? 100 : null),
      keyDown: () => undefined,
    });
    const { session, sent, tick } = rig(probe.definition);
    await tick();
    session.advance(50);
    session.keyDown("5", 60);
    session.keyUp("5", 80);
    session.advance(99);
    session.advance(104);
    await tick();
    session.advance(5000);
    await tick();
    expect(sent.slice(2)).toEqual([
      { v: 1, seq: 2, type: "key", now: 60, down: true, key: "5" },
      { v: 1, seq: 3, type: "key", now: 80, down: false, key: "5" },
      { v: 1, seq: 4, type: "advance", now: 104 },
    ]);
  });

  it("sends the frame as 504 transferred bytes, and only when it changed", async () => {
    const { port1, port2 } = new MessageChannel();
    open.push(() => {
      port1.close();
      port2.close();
    });
    // What each draw puts at the top left pixel: the start's, then one per key-down.
    const inks = [1, 1, 0, 0, 1] as const;
    let draws = 0;
    const probe = probeGame({
      keyDown: () => undefined,
      draw: (screen) => screen.set(0, 0, inks[draws++]),
    });
    serveGame(gamePort(port2), () => probe.definition);
    const ask = (message: HostMessage): Promise<WorkerMessage> => {
      const reply = new Promise<WorkerMessage>((resolve) => port1.once("message", resolve));
      port1.postMessage(message);
      return reply;
    };
    await ask({ v: 1, seq: 0, type: "load", package: null });
    const dones = [await ask({ v: 1, seq: 1, type: "start", start: startOf(), fonts: FONTS })];
    for (let seq = 2; seq < 10; seq++) {
      // The game has no keyUp, so a release is no call and draws nothing.
      dones.push(await ask({ v: 1, seq, type: "key", now: seq, down: seq % 2 === 0, key: "5" }));
    }
    const frames = dones.map((reply) => (reply.type === "done" ? reply.frame : null));
    expect(frames.map((frame) => frame !== undefined)).toEqual([
      true,
      false,
      false,
      true,
      false,
      false,
      false,
      true,
      false,
    ]);
    for (const frame of frames) {
      if (frame === undefined) continue;
      expect(frame).toBeInstanceOf(ArrayBuffer);
      expect(frame!.byteLength).toBe(504);
    }
    expect(new Uint8Array(frames[0]!)[0]).toBe(0x80);
    expect(new Uint8Array(frames[3]!)[0]).toBe(0);
  });
});

describe("serveGame", () => {
  /** Posts messages to a served port and returns the replies. */
  async function serve(
    messages: readonly unknown[],
    load: (pkg: unknown) => GameDefinition = () => counterGame,
  ) {
    const { port1, port2 } = new MessageChannel();
    open.push(() => {
      port1.close();
      port2.close();
    });
    serveGame(gamePort(port2), load);
    const replies: WorkerMessage[] = [];
    for (const message of messages) {
      const reply = new Promise<WorkerMessage>((resolve) => port1.once("message", resolve));
      port1.postMessage(message);
      replies.push(await reply);
    }
    return replies;
  }
  const load = { v: 1, seq: 0, type: "load", package: null };
  const start = { v: 1, seq: 1, type: "start", start: startOf(), fonts: FONTS };

  it("answers a package that does not load with an error", async () => {
    const replies = await serve([load], () => {
      throw new Error("not a game");
    });
    expect(replies).toEqual([{ v: 1, seq: 0, type: "error", message: "not a game" }]);
  });

  it("answers a definition with a bad manifest with an error", async () => {
    const [reply] = await serve([load], () => probeGame({ manifest: { id: "Bad Id" } }).definition);
    expect(reply).toMatchObject({
      type: "error",
      message: expect.stringContaining("manifest: id"),
    });
  });

  it("answers what it cannot take with an error", async () => {
    expect(await serve([start])).toEqual([
      { v: 1, seq: 1, type: "error", message: "No game is loaded" },
    ]);
    expect(await serve([load, { v: 1, seq: 1, type: "advance", now: 5 }])).toMatchObject([
      { type: "loaded" },
      { seq: 1, type: "error", message: "No session has started" },
    ]);
    expect(await serve([load, start, { ...start, seq: 2 }, { ...load, seq: 3 }])).toMatchObject([
      { type: "loaded" },
      { type: "done" },
      { seq: 2, type: "error", message: "A worker serves one session" },
      { seq: 3, type: "error", message: "A game is already loaded" },
    ]);
    expect(
      await serve([
        { ...load, v: 2 },
        { v: 1, seq: 1, type: "tick" },
      ]),
    ).toMatchObject([
      { seq: 0, type: "error", message: "This worker speaks protocol 1" },
      { seq: 1, type: "error", message: "Unknown message" },
    ]);
  });

  it("answers a host's mistake with an error and plays on", async () => {
    const replies = await serve([
      load,
      start,
      { v: 1, seq: 2, type: "advance", now: 500 },
      { v: 1, seq: 3, type: "advance", now: 400 },
      { v: 1, seq: 4, type: "key", now: 500, down: true, key: "ok" },
      { v: 1, seq: 5, type: "key", now: 500, down: true, key: "5" },
    ]);
    expect(replies.slice(3)).toMatchObject([
      { seq: 3, type: "error", message: expect.stringContaining("never decrease") },
      { seq: 4, type: "error", message: '"ok" is not a game key' },
      { seq: 5, type: "done", effects: [{ kind: "sound", at: 500, sound: "eat" }] },
    ]);
  });

  it("reports the session's failure with what came before it", async () => {
    const probe = probeGame({
      update(now, ctx) {
        ctx.vibrate(now + 1);
        if (now === 200) throw new Error("boom");
        return 100;
      },
    });
    const replies = await serve(
      [load, start, { v: 1, seq: 2, type: "advance", now: 1000 }],
      () => probe.definition,
    );
    expect(replies[2]).toEqual({
      v: 1,
      seq: 2,
      type: "done",
      wake: null,
      effects: [{ kind: "vibrate", at: 100, ms: 101 }],
      failure: "game: boom",
    });
  });

  it("stops listening at dispose", async () => {
    const { port1, port2 } = new MessageChannel();
    open.push(() => {
      port1.close();
      port2.close();
    });
    const port: GamePort = {
      postMessage: (message) => port2.postMessage(message),
      onmessage: null,
    };
    serveGame(port, () => counterGame);
    expect(port.onmessage).not.toBeNull();
    port.onmessage!({ data: load });
    port.onmessage!({ data: start });
    port.onmessage!({ data: { v: 1, seq: 2, type: "dispose" } });
    expect(port.onmessage).toBeNull();
  });
});

describe("remoteGameModule: the schedule", () => {
  it("validates the manifest and refuses a start over the storage quota before connecting", () => {
    let connected = 0;
    const connect = () => {
      connected++;
      return { port: { postMessage() {}, onmessage: null }, terminate() {} };
    };
    const module = remoteGameModule(COUNTER_MANIFEST, connect);
    expect(module.manifest).toEqual(COUNTER_MANIFEST);
    expect(Object.isFrozen(module.manifest)).toBe(true);
    expect(() => remoteGameModule({ ...COUNTER_MANIFEST, id: "No" }, connect)).toThrow(
      "Invalid game manifest: id",
    );
    expect(() => module.start(startOf({ storage: new Uint8Array(5) }), FONTS)).toThrow(
      "start.storage holds 5 bytes; counter may keep 4",
    );
    expect(connected).toBe(0);
  });

  it("exchanges nothing while the game sleeps", async () => {
    const probe = probeGame();
    const { session, types, tick } = rig(probe.definition);
    await tick();
    expect(session.wake()).toBeNull();
    for (let now = 1; now <= 3000; now += 7) session.advance(now);
    await tick(10);
    expect(types()).toEqual(["load", "start"]);
    expect(probe.calls).toEqual(["update@0", "draw"]);
  });

  it("advances only once the session time reaches the last reply's wake", async () => {
    const probe = probeGame(beating(100));
    const { session, sent, tick, mostAdvances } = rig(probe.definition, { delay: () => 4 });
    for (let now = 0; now <= 1000; now++) {
      session.advance(now);
      await tick(1);
    }
    const advances = sent.filter((message) => message.type === "advance");
    expect(advances.map((message) => message.now)).toEqual([
      100, 200, 300, 400, 500, 600, 700, 800, 900, 1000,
    ]);
    expect(mostAdvances()).toBe(1);
    expect(probe.calls.filter((call) => call !== "draw")).toEqual(
      Array.from({ length: 11 }, (_, i) => `update@${i * 100}`),
    );
  });

  it("never has two advances in flight, however slow the worker", async () => {
    const probe = probeGame(beating(100));
    const reference = probeGame(beating(100));
    const mirror = local(reference.definition);
    const { session, sent, tick, mostAdvances } = rig(probe.definition, { delay: () => 250 });
    for (let now = 0; now <= 2000; now++) {
      session.advance(now);
      mirror.advance(now);
      session.advance(now);
      await tick(1);
    }
    await tick(300);
    session.advance(2000);
    await tick(300);
    expect(mostAdvances()).toBe(1);
    expect(sent.filter((message) => message.type === "advance").length).toBeLessThan(10);
    // The game was still called at exactly the times it asked for.
    expect(probe.calls).toEqual(reference.calls);
    expect(session.wake()).toBe(mirror.wake());
  });

  it("reports no wake while an advance is in flight", async () => {
    const { session, tick } = rig(probeGame(beating(100)).definition, { delay: () => 30 });
    await tick(30);
    expect(session.wake()).toBe(100);
    session.advance(100);
    expect(session.wake()).toBeNull();
    await tick(29);
    expect(session.wake()).toBeNull();
    await tick(1);
    expect(session.wake()).toBe(200);
  });

  it("a key sent before the reply that rescheduled a wake lands as in localGame", async () => {
    const script: ProbeScript = {
      update: (now) => (now < 300 ? 100 : null),
      keyDown: (key) => (key === "1" ? 35 : key === "0" ? null : undefined),
      keyUp: () => undefined,
    };
    const probe = probeGame(script);
    const reference = probeGame(script);
    const mirror = local(reference.definition);
    // No reply arrives until long after every key was sent: the host knows no wake at all.
    const { session, tick } = rig(probe.definition, {
      delay: () => 5000,
      remote: { watchdogMs: 60_000, loadWatchdogMs: 60_000 },
    });
    const keys: [GameKey, number, boolean][] = [
      ["5", 250, true],
      ["5", 260, false],
      ["1", 300, true],
      ["1", 320, false],
      ["0", 335, true],
      ["1", 400, false],
      ["1", 410, true],
    ];
    for (const [key, now, down] of keys) {
      for (const each of [session, mirror]) {
        if (down) each.keyDown(key, now);
        else each.keyUp(key, now);
      }
    }
    mirror.advance(1000);
    await tick(10_000);
    session.advance(1000);
    await tick(10_000);
    expect(probe.calls).toEqual(reference.calls);
    expect(probe.calls.filter((call) => call !== "draw")).toEqual([
      "update@0",
      "update@100",
      "update@200",
      "down 5@250",
      "up 5@260",
      "update@300",
      "down 1@300",
      "up 1@320",
      "update@335",
      "down 0@335",
      "down 1@410",
      "update@445",
    ]);
    expect(session.wake()).toBe(mirror.wake());
    expect(session.failure).toBeUndefined();
  });
});

describe("remoteGameModule: what arrives", () => {
  it("frame() lags until the reply and then is localGame's", async () => {
    const mirror = local(counterGame);
    const { session, tick } = rig(counterGame, { delay: () => 20 });
    expect(session.frame()).toBeUndefined();
    await tick(19);
    expect(session.frame()).toBeUndefined();
    expect(session.wake()).toBeNull();
    await tick(1);
    expect(session.frame()).toEqual(mirror.frame());
    expect(session.wake()).toBe(mirror.wake());
    const before = session.frame();
    session.keyDown("5", 40);
    mirror.keyDown("5", 40);
    await tick(19);
    expect(session.frame()).toBe(before);
    expect(session.drain()).toEqual([]);
    await tick(1);
    expect(session.frame()).toEqual(mirror.frame());
    expect(session.frame()).not.toEqual(before);
    expect(session.drain()).toEqual(mirror.drain());
  });

  const KEYS: Readonly<Record<number, readonly [GameKey, boolean]>> = {
    90: ["5", true],
    130: ["5", false],
    300: ["8", true],
    700: ["1", true],
    701: ["1", false],
    900: ["8", false],
    1000: ["2", true],
    1100: ["3", true],
    1200: ["0", true],
    1500: ["0", false],
    1800: ["7", true],
    2000: ["5", true],
  };

  it.each([1, 2, 3, 4])(
    "plays the same game as localGame for random reply delays of 0-30 ms (seed %i)",
    async (seed) => {
      const random = createRandom(seed);
      const start = startOf({ level: 2, choices: { step: 1 }, storage: Uint8Array.of(3) });
      const mirror = local(counterGame, start);
      const { session, tick } = rig(counterGame, { delay: () => random() % 31, start });
      // Before its first reply the host shows no frame at all.
      const localFrames: (Uint8Array | undefined)[] = [undefined];
      const localEffects: GameEffect[] = [];
      const remoteEffects: GameEffect[] = [];
      let behind = 0;
      for (let now = 0; now <= 6200; now++) {
        for (const each of [mirror, session]) {
          each.advance(now);
          const key = KEYS[now];
          if (key?.[1]) each.keyDown(key[0], now);
          else if (key) each.keyUp(key[0], now);
        }
        await tick(1);
        localFrames.push(mirror.frame());
        localEffects.push(...mirror.drain());
        remoteEffects.push(...session.drain());
        // What the host shows is a frame the game drew, never an invention, and it is at most two
        // round trips old: a wake that falls due while an advance is in flight waits for its reply.
        const shown = session.frame();
        const lag = localFrames
          .slice(-64)
          .reverse()
          .findIndex((frame) =>
            frame === undefined || shown === undefined
              ? frame === shown
              : frame.every((byte, i) => byte === shown[i]),
          );
        expect(lag, `the frame shown at ${now} ms`).toBeGreaterThanOrEqual(0);
        behind = Math.max(behind, lag);
      }
      await tick(40);
      remoteEffects.push(...session.drain());
      expect(remoteEffects).toEqual(localEffects);
      expect(remoteEffects.at(-1)).toMatchObject({ kind: "over", at: 6000 });
      expect(session.frame()).toEqual(mirror.frame());
      expect(session.wake()).toBeNull();
      expect(session.failure).toBeUndefined();
      expect(behind).toBeGreaterThan(0);
    },
  );

  it("gives effects as frozen plain data of its own", async () => {
    const { session, tick, replies } = rig(counterGame, { start: startOf() });
    session.keyDown("1", 10);
    session.keyDown("3", 20);
    await tick();
    const [sound, save] = session.drain() as [
      Extract<GameEffect, { kind: "sound" }>,
      Extract<GameEffect, { kind: "save" }>,
    ];
    expect(Object.isFrozen(sound)).toBe(true);
    expect(Object.isFrozen(sound.sound)).toBe(true);
    expect(Object.isFrozen((sound.sound as { notes: readonly unknown[] }).notes[0])).toBe(true);
    expect(save.bytes).toEqual(Uint8Array.of(0));
    const arrived = (replies.at(-1) as Extract<WorkerMessage, { type: "done" }>).effects[0];
    expect((arrived as { bytes: Uint8Array }).bytes).not.toBe(save.bytes);
    expect(session.drain()).toEqual([]);
  });

  it("ends at over: no wake, and nothing more is sent", async () => {
    const { session, tick, types } = rig(counterGame);
    session.keyDown("*", 50);
    await tick();
    expect(session.drain()).toEqual([{ kind: "over", at: 50, score: 0 }]);
    expect(session.wake()).toBeNull();
    const before = types().length;
    session.keyDown("5", 60);
    session.advance(9000);
    session.advance(1);
    await tick();
    expect(types().length).toBe(before);
    expect(session.failure).toBeUndefined();
  });

  it("accepts the empty replies to what was in flight at over", async () => {
    const { session, tick, replies } = rig(counterGame, { delay: () => 10 });
    session.keyDown("*", 50);
    session.keyDown("5", 60);
    session.keyUp("5", 70);
    await tick(10);
    expect(replies).toHaveLength(5);
    expect(session.failure).toBeUndefined();
    expect(session.drain()).toEqual([{ kind: "over", at: 50, score: 0 }]);
  });

  it("passes on over without a score", async () => {
    const probe = probeGame({
      update(_now, ctx) {
        ctx.over();
        return null;
      },
    });
    const { session, tick } = rig(probe.definition);
    await tick();
    expect(session.drain()).toEqual([{ kind: "over", at: 0, score: undefined }]);
    expect(session.failure).toBeUndefined();
  });

  it("throws on a host's own mistakes, as localGame does", async () => {
    const { session, tick, types } = rig(counterGame);
    await tick();
    session.advance(100);
    expect(() => session.advance(99)).toThrow(
      "Session time is whole ms that never decrease: got 99 after 100",
    );
    expect(() => session.keyDown("5", 100.5)).toThrow(RangeError);
    expect(() => session.keyDown("ok" as GameKey, 200)).toThrow('"ok" is not a game key');
    expect(types()).toEqual(["load", "start"]);
  });
});

describe("remoteGameModule: D19's bounds are per game call", () => {
  it("accepts a late host's reply that carries many full calls", async () => {
    const script: ProbeScript = {
      create: (ctx) => {
        for (let i = 0; i < MAX_EFFECTS_PER_REPLY; i++) ctx.vibrate(1);
      },
      update(now, ctx) {
        for (let i = 0; i < MAX_EFFECTS_PER_REPLY; i++) ctx.vibrate(now + 1);
        return 0;
      },
      keyDown(_key, _now, ctx) {
        for (let i = 0; i < MAX_EFFECTS_PER_REPLY; i++) ctx.sound("eat");
        return undefined;
      },
    };
    const mirror = local(probeGame(script).definition);
    const { session, tick, replies } = rig(probeGame(script).definition);
    await tick();
    // The start carries two calls at 0 ms: `create` and `update(0)`.
    expect(session.drain()).toHaveLength(2 * MAX_EFFECTS_PER_REPLY);
    // Half a second late: fifty wakes of 64 effects each, then the key's 64, in one reply.
    session.keyDown("5", 500);
    await tick();
    mirror.drain();
    mirror.keyDown("5", 500);
    expect(session.failure).toBeUndefined();
    const effects = session.drain();
    expect(effects).toHaveLength(51 * MAX_EFFECTS_PER_REPLY);
    expect(effects).toEqual(mirror.drain());
    expect(replies).toHaveLength(3);
  });

  it("accepts as many notes as each call may make", async () => {
    const tune = { notes: Array.from({ length: MAX_NOTES_PER_REPLY }, () => ({ hz: 440, ms: 1 })) };
    const probe = probeGame({
      update(_now, ctx) {
        ctx.sound(tune);
        return 10;
      },
    });
    const { session, tick } = rig(probe.definition);
    await tick();
    session.advance(30);
    await tick();
    expect(session.failure).toBeUndefined();
    const effects = session.drain();
    expect(effects).toHaveLength(4);
    expect(effects[3]).toEqual({ kind: "sound", at: 30, sound: tune });
  });
});

describe("remoteGameModule: failures", () => {
  it("passes on the game's own failure, with the effects before it", async () => {
    const script: ProbeScript = {
      update(now, ctx) {
        ctx.vibrate(now + 1);
        return 100;
      },
      keyDown() {
        throw new Error("boom");
      },
    };
    const mirror = local(probeGame(script).definition);
    const { session, tick, terminated } = rig(probeGame(script).definition);
    for (const each of [mirror, session]) each.keyDown("5", 250);
    await tick();
    expect(session.failure).toBe("game: boom");
    expect(session.failure).toBe(mirror.failure);
    expect(session.drain()).toEqual(mirror.drain());
    expect(session.frame()).toEqual(mirror.frame());
    expect(session.wake()).toBeNull();
    expect(session.violation).toBeUndefined();
    expect(terminated()).toBe(1);
  });

  it("fails `clock` when the session time runs out, even for a sleeping game", async () => {
    const { session, tick, types, terminated } = rig(probeGame().definition);
    await tick();
    session.advance(MAX_SESSION_MS - 1);
    await tick();
    expect(types()).toEqual(["load", "start"]);
    session.advance(MAX_SESSION_MS);
    session.advance(MAX_SESSION_MS);
    await tick();
    expect(types()).toEqual(["load", "start", "advance"]);
    expect(session.failure).toBe("clock");
    expect(terminated()).toBe(1);
  });

  it("fails `game` when the package does not load", async () => {
    const { session, tick, terminated } = rig(counterGame, {
      load() {
        throw new Error("the factory threw");
      },
    });
    await tick();
    expect(session.failure).toBe("game: the factory threw");
    expect(session.frame()).toBeUndefined();
    expect(terminated()).toBe(1);
  });

  describe("the watchdog", () => {
    const silentFrom =
      (first: number) =>
      (reply: Reply, index: number): unknown[] =>
        index < first ? [reply] : [];

    it("gives a load five seconds", async () => {
      const { session, tick, terminated } = rig(counterGame, { intercept: silentFrom(0) });
      await tick(WATCHDOG_MS.load - 1);
      expect(session.failure).toBeUndefined();
      expect(terminated()).toBe(0);
      await tick(1);
      expect(session.failure).toBe("watchdog");
      expect(session.wake()).toBeNull();
      expect(terminated()).toBe(1);
      await tick(10_000);
      expect(terminated()).toBe(1);
    });

    it("gives a reply one second while playing, from when it became the oldest unanswered", async () => {
      const { session, tick, terminated } = rig(counterGame, {
        intercept: silentFrom(1),
        delay: () => 300,
      });
      // The load is answered at 300 ms; the start then has its second.
      await tick(300 + WATCHDOG_MS.play - 1);
      expect(session.failure).toBeUndefined();
      await tick(1);
      expect(session.failure).toBe("watchdog");
      expect(terminated()).toBe(1);
    });

    it("trips on a key the worker never answers", async () => {
      const { session, tick, terminated } = rig(counterGame, {
        intercept: silentFrom(3),
        remote: { watchdogMs: 50 },
      });
      await tick(400);
      session.keyDown("5", 400);
      await tick(400);
      expect(session.failure).toBeUndefined();
      session.keyUp("5", 800);
      await tick(49);
      expect(session.failure).toBeUndefined();
      await tick(1);
      expect(session.failure).toBe("watchdog");
      expect(session.violation).toBeUndefined();
      expect(terminated()).toBe(1);
    });

    it("does not trip while replies keep coming, nor while nothing is asked", async () => {
      const { session, tick, terminated } = rig(counterGame, {
        delay: () => 40,
        remote: { watchdogMs: 50, loadWatchdogMs: 50 },
      });
      for (let now = 0; now <= 2000; now++) {
        session.advance(now);
        if (now % 45 === 0) session.keyDown("2", now);
        if (now % 45 === 20) session.keyUp("2", now);
        await tick(1);
      }
      session.keyDown("0", 2001);
      await tick(5000);
      expect(session.failure).toBeUndefined();
      expect(terminated()).toBe(0);
    });

    it("uses setTimeout unless told otherwise", async () => {
      const { port1, port2 } = new MessageChannel();
      let terminated = 0;
      const module = remoteGameModule(
        COUNTER_MANIFEST,
        () => ({
          port: gamePort(port1),
          terminate() {
            terminated++;
            port1.close();
            port2.close();
          },
        }),
        { loadWatchdogMs: 20 },
      );
      const session = module.start(startOf(), FONTS);
      await session.settled();
      expect(session.failure).toBe("watchdog");
      expect(terminated).toBe(1);
    });
  });

  describe("protocol violations", () => {
    const TICKING: ProbeScript = {
      update(now, ctx) {
        ctx.vibrate(now + 1);
        return 100;
      },
      keyDown: () => undefined,
    };
    type Done = Reply & { effects: Record<string, unknown>[]; wake: number | null };
    /** The reply to the key the test presses at 250 ms, after wakes at 100 and 200. */
    const KEY_REPLY = 2;
    /** The cases that send the honest reply first. */
    const AFTER_A_GOOD_REPLY = ["a reply nothing waits for", "the same reply twice"];
    const cases: Record<string, (reply: Done) => readonly unknown[]> = {
      "a reply out of order": (reply) => [{ ...reply, seq: reply.seq + 1 }],
      "a reply nothing waits for": (reply) => [reply, { ...reply, seq: reply.seq + 1 }],
      "the same reply twice": (reply) => [reply, reply],
      "another protocol version": (reply) => [{ ...reply, v: 2 }],
      "a message that is no object": () => ["done"],
      "a null message": () => [null],
      "a reply of an unknown type": (reply) => [{ ...reply, type: "tick" }],
      "a loaded where a done is due": (reply) => [
        { v: 1, seq: reply.seq, type: "loaded", manifest: COUNTER_MANIFEST },
      ],
      "an error where a done is due": (reply) => [
        { v: 1, seq: reply.seq, type: "error", message: "no" },
      ],
      "a frame of another length": (reply) => [{ ...reply, frame: new ArrayBuffer(503) }],
      "a frame that is no ArrayBuffer": (reply) => [{ ...reply, frame: new Uint8Array(504) }],
      // 250 ms after the start: 25 wakes and the key, of 64 effects each.
      "more effects than its calls can make": (reply) => [
        {
          ...reply,
          effects: Array.from({ length: 26 * MAX_EFFECTS_PER_REPLY + 1 }, () => reply.effects[0]),
        },
      ],
      "more notes than its calls can make": (reply) => [
        {
          ...reply,
          effects: Array.from({ length: 27 }, () => ({
            kind: "sound",
            at: 250,
            sound: { notes: Array.from({ length: MAX_NOTES_PER_REPLY }, () => ({ hz: 1, ms: 1 })) },
          })),
        },
      ],
      "effects that are no list": (reply) => [{ ...reply, effects: undefined }],
      "an effect that is no object": (reply) => [{ ...reply, effects: ["over"] }],
      "an effect of an unknown kind": (reply) => [
        { ...reply, effects: [{ kind: "fetch", at: 250, url: "https://example.com" }] },
      ],
      "a vibration that is not an integer": (reply) => [
        { ...reply, effects: [{ kind: "vibrate", at: 250, ms: 1.5 }] },
      ],
      "a vibration of 0 ms": (reply) => [
        { ...reply, effects: [{ kind: "vibrate", at: 250, ms: 0 }] },
      ],
      "a sound that is not one": (reply) => [
        { ...reply, effects: [{ kind: "sound", at: 250, sound: "beep" }] },
      ],
      "a sound without notes": (reply) => [
        { ...reply, effects: [{ kind: "sound", at: 250, sound: {} }] },
      ],
      "a note of 0 Hz": (reply) => [
        { ...reply, effects: [{ kind: "sound", at: 250, sound: { notes: [{ hz: 0, ms: 10 }] } }] },
      ],
      "a note that is no object": (reply) => [
        { ...reply, effects: [{ kind: "sound", at: 250, sound: { notes: [440] } }] },
      ],
      "a save over the quota": (reply) => [
        { ...reply, effects: [{ kind: "save", at: 250, bytes: new Uint8Array(5) }] },
      ],
      "a save that is no Uint8Array": (reply) => [
        { ...reply, effects: [{ kind: "save", at: 250, bytes: [1, 2] }] },
      ],
      "a negative score": (reply) => [
        { ...reply, effects: [{ kind: "over", at: 250, score: -1 }] },
      ],
      "a score of 2^31": (reply) => [
        { ...reply, wake: null, effects: [{ kind: "over", at: 250, score: 2 ** 31 }] },
      ],
      "a score that is not a number": (reply) => [
        { ...reply, wake: null, effects: [{ kind: "over", at: 250, score: "9" }] },
      ],
      "an effect after the message's time": (reply) => [
        { ...reply, effects: [{ kind: "vibrate", at: 251, ms: 1 }] },
      ],
      "an effect before the message before": (reply) => [
        { ...reply, effects: [{ kind: "vibrate", at: -1, ms: 1 }] },
      ],
      "an effect at a fraction of a ms": (reply) => [
        { ...reply, effects: [{ kind: "vibrate", at: 100.5, ms: 1 }] },
      ],
      "effects that go back in time": (reply) => [
        {
          ...reply,
          effects: [
            { kind: "vibrate", at: 200, ms: 1 },
            { kind: "vibrate", at: 100, ms: 1 },
          ],
        },
      ],
      "a wake at the message's own time": (reply) => [{ ...reply, wake: 250 }],
      "a wake in the past": (reply) => [{ ...reply, wake: 100 }],
      "a wake at a fraction of a ms": (reply) => [{ ...reply, wake: 300.5 }],
      "a wake that is not a number": (reply) => [{ ...reply, wake: "soon" }],
      "no wake field": (reply) => [{ ...reply, wake: undefined }],
      "an infinite wake": (reply) => [{ ...reply, wake: Number.POSITIVE_INFINITY }],
      "two overs in one reply": (reply) => [
        {
          ...reply,
          wake: null,
          effects: [
            { kind: "over", at: 250, score: 1 },
            { kind: "over", at: 250, score: 2 },
          ],
        },
      ],
      "a failure no session reports": (reply) => [{ ...reply, wake: null, failure: "watchdog" }],
      "a failure that is not text": (reply) => [{ ...reply, wake: null, failure: 7 }],
      "a wake from a failed session": (reply) => [{ ...reply, failure: "game: x" }],
    };

    it.each(Object.keys(cases))("%s", async (name) => {
      const probe = probeGame(TICKING);
      const { session, tick, terminated } = rig(probe.definition, {
        intercept: (reply, index) => (index === KEY_REPLY ? cases[name]!(reply as Done) : [reply]),
      });
      session.keyDown("5", 250);
      await tick();
      expect(session.failure).toBe("protocol");
      expect(session.violation).toEqual(expect.any(String));
      expect(session.wake()).toBeNull();
      expect(terminated()).toBe(1);
      // A tampered reply gives the host nothing: only what honest replies brought is there.
      expect(session.drain()).toHaveLength(AFTER_A_GOOD_REPLY.includes(name) ? 3 : 1);
    });

    it("the untampered reply is fine", async () => {
      const probe = probeGame(TICKING);
      const { session, tick } = rig(probe.definition);
      session.keyDown("5", 250);
      await tick();
      expect(session.failure).toBeUndefined();
      expect(session.violation).toBeUndefined();
      expect(session.drain()).toHaveLength(3);
      expect(session.wake()).toBe(300);
    });

    it("a second over, in a later reply", async () => {
      const { session, tick } = rig(counterGame, {
        delay: () => 10,
        intercept: (reply, index) =>
          index === 3 ? [{ ...reply, effects: [{ kind: "over", at: 60, score: 1 }] }] : [reply],
      });
      session.keyDown("*", 50);
      session.keyDown("5", 60);
      await tick(10);
      expect(session.failure).toBe("protocol");
      expect(session.violation).toBe("a second over");
    });

    it.each([
      ["a frame", { frame: new ArrayBuffer(504) }],
      ["an effect", { effects: [{ kind: "vibrate", at: 60, ms: 1 }] }],
      ["a wake", { wake: 500 }],
      ["a failure", { failure: "game: late" }],
    ])("%s after over", async (_name, extra) => {
      const { session, tick, terminated } = rig(counterGame, {
        delay: () => 10,
        intercept: (reply, index) => (index === 3 ? [{ ...reply, ...extra }] : [reply]),
      });
      session.keyDown("*", 50);
      session.keyDown("5", 60);
      await tick(10);
      expect(session.failure).toBe("protocol");
      expect(session.violation).toBe("a reply that is not empty after over");
      expect(terminated()).toBe(1);
    });

    it("a worker that loaded another game", async () => {
      const { session, tick, terminated } = rig(counterGame, {
        load: () => probeGame({ manifest: { name: "Impostor" } }).definition,
      });
      await tick();
      expect(session.failure).toBe("protocol");
      expect(session.violation).toBe("the worker loaded a game with another manifest");
      expect(terminated()).toBe(1);
    });

    it.each([
      [
        "a done",
        (reply: Reply) => ({ v: 1, seq: reply.seq, type: "done", wake: null, effects: [] }),
      ],
      ["a manifest that is not valid", (reply: Reply) => ({ ...reply, manifest: { sdk: 1 } })],
      ["an error without a message", (reply: Reply) => ({ v: 1, seq: reply.seq, type: "error" })],
    ])("%s in reply to load", async (_name, tamper) => {
      const { session, tick } = rig(counterGame, {
        intercept: (reply, index) => (index === 0 ? [tamper(reply)] : [reply]),
      });
      await tick();
      expect(session.failure).toBe("protocol");
    });
  });
});

describe("remoteGameModule: dispose", () => {
  it("tells the worker, ends it once and ignores everything after", async () => {
    const { session, sent, tick, terminated } = rig(counterGame, { delay: () => 5 });
    await tick(5);
    session.keyDown("5", 10);
    session.dispose();
    expect(sent.at(-1)).toEqual({ v: 1, seq: 3, type: "dispose" });
    expect(terminated()).toBe(1);
    session.dispose();
    session.keyDown("5", 20);
    session.advance(5);
    await tick(2000);
    expect(terminated()).toBe(1);
    expect(sent).toHaveLength(4);
    expect(session.failure).toBeUndefined();
    expect(session.wake()).toBeNull();
    expect(session.drain()).toEqual([]);
  });

  it("does not message a worker it already ended", async () => {
    const { session, sent, tick, terminated } = rig(counterGame, { intercept: () => ["junk"] });
    await tick();
    expect(session.failure).toBe("protocol");
    const before = sent.length;
    session.dispose();
    expect(sent).toHaveLength(before);
    expect(terminated()).toBe(1);
  });

  it("settles what waited", async () => {
    const { session } = rig(counterGame, { delay: () => 1000 });
    const settled = session.settled();
    session.dispose();
    await settled;
    await session.settled();
  });
});

describe("over real ports", () => {
  function connect(definition: GameDefinition, options: RemoteGameOptions = {}) {
    return remoteGameModule(
      definition.manifest,
      () => {
        const { port1, port2 } = new MessageChannel();
        serveGame(gamePort(port2), () => definition);
        return {
          port: gamePort(port1),
          terminate() {
            port1.close();
            port2.close();
          },
        };
      },
      options,
    );
  }

  it("settled() resolves when every reply is in", async () => {
    const mirror = local(counterGame);
    const session = connect(counterGame).start(startOf(), FONTS);
    expect(session.frame()).toBeUndefined();
    await session.settled();
    expect(session.frame()).toEqual(mirror.frame());
    session.keyDown("5", 30);
    session.keyDown("2", 40);
    mirror.keyDown("5", 30);
    mirror.keyDown("2", 40);
    await session.settled();
    expect(session.drain()).toEqual(mirror.drain());
    expect(session.frame()).toEqual(mirror.frame());
    session.dispose();
  });

  it("checkRemoteReplay passes the replay localGame recorded", async () => {
    const start = startOf({ level: 3, choices: { step: 1 }, storage: Uint8Array.of(9) });
    const input = "90:5 300:8+ 700:1 900:8- 1000:2 1100:3 1200:0 1500:7 2000:5";
    const replay = recordReplay(localGame(counterGame), start, input, 7000);
    expect(replay.until).toBe(6000);
    expect(checkReplay(localGame(counterGame), replay)).toBeUndefined();
    expect(await checkRemoteReplay(connect(counterGame), replay)).toBeUndefined();
  });

  it("checkRemoteReplay passes a replay that ends before the game does", async () => {
    const replay = recordReplay(localGame(counterGame), startOf(), "90:5 400:0", 1000);
    expect(replay.until).toBe(1000);
    expect(await checkRemoteReplay(connect(counterGame), replay)).toBeUndefined();
  });

  it("checkRemoteReplay reports what checkReplay reports", async () => {
    const replay = recordReplay(localGame(counterGame), startOf(), "90:5 700:2 1000:*", 7000);
    const edited = {
      ...replay,
      effects: replay.effects.map((effect) =>
        effect.kind === "vibrate" ? { ...effect, ms: effect.ms + 1 } : effect,
      ),
    };
    const expected = checkReplay(localGame(counterGame), edited);
    expect(expected).toMatchObject({ at: 700 });
    expect(await checkRemoteReplay(connect(counterGame), edited)).toEqual(expected);

    const hashed = { ...replay, hash: (replay.hash ^ 1) >>> 0 };
    expect(await checkRemoteReplay(connect(counterGame), hashed)).toEqual(
      checkReplay(localGame(counterGame), hashed),
    );
  });

  it("checkRemoteReplay reports a game that fails in the worker", async () => {
    const replay = recordReplay(localGame(counterGame), startOf(), "90:5", 1000);
    const failing: GameDefinition = {
      manifest: COUNTER_MANIFEST,
      create(ctx) {
        const game = counterGame.create(ctx);
        return {
          ...game,
          keyDown() {
            throw new Error("boom");
          },
        };
      },
    };
    expect(await checkRemoteReplay(connect(failing), replay)).toEqual(
      checkReplay(localGame(failing), replay),
    );
    expect(checkReplay(localGame(failing), replay)).toMatchObject({
      at: 90,
      message: "the game failed at 90 ms: game: boom",
    });
  });
});
