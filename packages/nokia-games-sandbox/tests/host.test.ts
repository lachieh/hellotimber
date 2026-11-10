import type { MessagePort } from "node:worker_threads";
import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  CONFORMANCE_MANIFEST,
  CONFORMANCE_PACKAGES,
  CONFORMANCE_REPLAY,
  CONFORMANCE_WASM,
  GAME_DIGITS,
  checkRemoteReplay,
  parseReplay,
} from "@hellotimber/nokia-games-sdk";
import { createGameSandbox, type GameSandboxOptions } from "../src/host";
import { SANDBOX_HTML } from "../src/sandbox-html";
import { SELF_TEST_WORKER_SOURCE } from "../src/self-test";
import { GAME_WORKER_SOURCE } from "../src/worker-source";
import { fakeFrame, type FakeFrameOptions } from "./support/fake-frame";
import { HOSTILE_MANIFEST, START, gamePackage, said, scriptPackage } from "./support/hostile";

const closing: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of closing.splice(0)) await close();
});

/** A sandbox over the fake frame, loaded unless the test says otherwise. */
function rig(
  options: FakeFrameOptions & { readonly sandbox?: GameSandboxOptions; readonly load?: false } = {},
) {
  const dom = fakeFrame(options);
  const sandbox = createGameSandbox({ ...options.sandbox, container: dom.container });
  closing.push(async () => {
    sandbox.dispose();
    await dom.close();
  });
  if (options.load !== false) dom.load();
  return { ...dom, sandbox };
}

const FONTS = { game: GAME_DIGITS };
const REPLAY = parseReplay(CONFORMANCE_REPLAY);

describe("createGameSandbox", () => {
  it("adds one hidden sandboxed iframe holding the sandbox document", () => {
    const { frame, appended } = rig();
    expect(appended).toEqual([frame]);
    // allow-scripts alone: with allow-same-origin the document would have the host's origin.
    expect(frame.attributes).toEqual({ sandbox: "allow-scripts", "aria-hidden": "true" });
    expect(frame.hidden).toBe(true);
    expect(frame.srcdoc).toBe(SANDBOX_HTML);
    expect(frame.src).toBeUndefined();
  });

  it("points the iframe at a served copy when the host gives one", () => {
    const { frame } = rig({ sandbox: { src: "/sandbox.html" } });
    expect(frame.src).toBe("/sandbox.html");
    expect(frame.srcdoc).toBeUndefined();
    expect(frame.attributes.sandbox).toBe("allow-scripts");
  });

  it("posts nothing to the frame until it has loaded", async () => {
    const { sandbox, workers, load } = rig({ load: false });
    const installed = sandbox.install(CONFORMANCE_PACKAGES.js);
    const tested = sandbox.selfTest();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(workers).toEqual([]);
    load();
    expect((await tested).ok).toBe(true);
    expect((await installed).manifest).toEqual(CONFORMANCE_MANIFEST);
  });
});

describe("selfTest", () => {
  it("runs the probe worker in the frame once, reports it and ends it", async () => {
    const { sandbox, workers } = rig();
    const report = await sandbox.selfTest();
    expect(report.ok).toBe(true);
    expect(await sandbox.selfTest()).toBe(report);
    expect(workers.map((worker) => worker.source)).toEqual([SELF_TEST_WORKER_SOURCE]);
    await workers[0]!.exited;
    expect(workers[0]!.stopped).toBe(true);
  });

  it("reports the probes the browser let through", async () => {
    const probes = {
      fetch: "blocked",
      WebSocket: "allowed",
      importScripts: "blocked",
      Worker: "blocked",
      XMLHttpRequest: "blocked",
    };
    const { sandbox } = rig({ probes });
    expect(await sandbox.selfTest()).toEqual({ ok: false, probes });
  });
});

describe("install", () => {
  it("refuses every package while a probe is allowed, and starts no game worker", async () => {
    const { sandbox, workers } = rig({ probes: { fetch: "blocked", Worker: "blocked" } });
    await expect(sandbox.install(CONFORMANCE_PACKAGES.js)).rejects.toThrow(
      "This browser does not confine the game sandbox (WebSocket, importScripts, XMLHttpRequest allowed); user games stay off",
    );
    await expect(sandbox.install(CONFORMANCE_PACKAGES.wasm)).rejects.toThrow(/does not confine/);
    expect(workers.map((worker) => worker.source)).toEqual([SELF_TEST_WORKER_SOURCE]);
  });

  it("refuses an invalid package before it starts anything", async () => {
    const { sandbox, workers } = rig();
    await expect(sandbox.install({ format: "nokia-game 0" })).rejects.toThrow(
      /^Invalid game package: format/,
    );
    await expect(sandbox.install("{")).rejects.toThrow("Invalid game package: expected JSON text");
    expect(workers).toEqual([]);
  });

  it("loads the package once in a worker of its own, which it then ends", async () => {
    const { sandbox, workers } = rig();
    const module = await sandbox.install(CONFORMANCE_PACKAGES.js);
    expect(module.manifest).toEqual(CONFORMANCE_MANIFEST);
    expect(workers.map((worker) => worker.source)).toEqual([
      SELF_TEST_WORKER_SOURCE,
      GAME_WORKER_SOURCE,
    ]);
    await workers[1]!.exited;
    expect(workers[1]!.stopped).toBe(true);
  });

  it("sends a Wasm module to the worker as bytes and keeps its own", async () => {
    const loads: Record<string, unknown>[] = [];
    const { sandbox } = rig({
      worker(_source: string, port: MessagePort) {
        port.on("message", (message: { package: Record<string, unknown> }) => {
          loads.push(message);
          const loaded = { v: 1, seq: 0, type: "loaded", manifest: message.package.manifest };
          port.postMessage(loaded);
        });
        return { exited: Promise.resolve(), terminate() {} };
      },
    });
    await sandbox.install(JSON.stringify(CONFORMANCE_PACKAGES.wasm));
    expect(loads).toEqual([
      {
        v: 1,
        seq: 0,
        type: "load",
        package: { format: "nokia-game 1", manifest: CONFORMANCE_MANIFEST, wasm: CONFORMANCE_WASM },
      },
    ]);
  });

  it("rejects a game that does not load, with the game's reason", async () => {
    const { sandbox, workers } = rig();
    await expect(
      sandbox.install(scriptPackage(`throw new Error("no game today");`)),
    ).rejects.toThrow("hostile did not load: no game today");
    const other = `return { manifest: { ...manifest, name: "Other" }, create() {} };`;
    await expect(sandbox.install(scriptPackage(other))).rejects.toThrow(
      "hostile did not load: The game's manifest is not the package's",
    );
    await expect(
      sandbox.install(scriptPackage(`return fetch("https://example.com/");`)),
    ).rejects.toThrow(/^hostile did not load: .*fetch/);
    await Promise.all(workers.map((worker) => worker.exited));
    expect(workers.every((worker) => worker.stopped)).toBe(true);
  });

  it("rejects a worker that vouches for another manifest or says something else", async () => {
    const replies: unknown[] = [
      { v: 1, seq: 0, type: "loaded", manifest: CONFORMANCE_MANIFEST },
      { v: 1, seq: 0, type: "done", wake: null, effects: [] },
      { v: 1, seq: 1, type: "loaded", manifest: HOSTILE_MANIFEST },
      "loaded",
    ];
    const { sandbox } = rig({
      worker(_source: string, port: MessagePort) {
        port.on("message", () => port.postMessage(replies.shift()));
        return { exited: Promise.resolve(), terminate() {} };
      },
    });
    const pkg = gamePackage(`{ update() { return null; }, draw() {} }`);
    await expect(sandbox.install(pkg)).rejects.toThrow("the worker loaded another manifest");
    for (let i = 0; i < 3; i++) {
      await expect(sandbox.install(pkg)).rejects.toThrow("the worker sent no reply to load");
    }
  });

  it("ends a package that never finishes loading, on the load watchdog", async () => {
    const { sandbox, workers } = rig({ sandbox: { loadWatchdogMs: 300 } });
    const sent = performance.now();
    await expect(sandbox.install(scriptPackage("for (;;) {}"))).rejects.toThrow(
      "hostile did not load within 300 ms",
    );
    await workers[1]!.exited;
    expect(performance.now() - sent).toBeLessThan(400);
  });
});

describe("an installed module", () => {
  for (const form of ["js", "wasm"] as const) {
    it(`plays the conformance replay from the ${form} package, in a worker per session`, async () => {
      const { sandbox, workers } = rig();
      const module = await sandbox.install(CONFORMANCE_PACKAGES[form]);
      expect(await checkRemoteReplay(module, REPLAY)).toBeUndefined();
      expect(await checkRemoteReplay(module, REPLAY)).toBeUndefined();
      // The probe, the install's load, and one worker for each of the two sessions.
      expect(workers).toHaveLength(4);
      await Promise.all(workers.map((worker) => worker.exited));
      expect(workers.every((worker) => worker.stopped)).toBe(true);
    });
  }

  it("ends the worker of a session whose game loops forever", async () => {
    const { sandbox, workers } = rig({ sandbox: { watchdogMs: 300 } });
    const module = await sandbox.install(
      gamePackage(`{ update(now) { if (now > 0) for (;;) {} return 100; }, draw() {} }`),
    );
    const session = module.start(START, FONTS);
    await session.settled();
    const sent = performance.now();
    session.advance(100);
    await session.settled();
    expect(session.failure).toBe("watchdog");
    await workers[2]!.exited;
    expect(performance.now() - sent).toBeLessThan(400);
  });

  it("runs sessions side by side, each with its own state", async () => {
    const { sandbox } = rig();
    const module = await sandbox.install(
      gamePackage(`{
        presses: 0,
        update() { return null; },
        keyDown() { say(ctx, ++this.presses); },
        draw() {},
      }`),
    );
    const first = module.start(START, FONTS);
    const second = module.start(START, FONTS);
    first.keyDown("5", 10);
    first.keyDown("6", 20);
    second.keyDown("5", 30);
    await Promise.all([first.settled(), second.settled()]);
    expect(said(first)).toEqual(["1", "2"]);
    expect(said(second)).toEqual(["1"]);
    first.dispose();
    second.dispose();
  });
});

describe("dispose", () => {
  it("ends every worker and removes the iframe", async () => {
    const { sandbox, frame, workers } = rig();
    const module = await sandbox.install(CONFORMANCE_PACKAGES.js);
    const session = module.start(REPLAY.start, FONTS);
    await session.settled();
    expect(workers[2]!.stopped).toBe(false);
    sandbox.dispose();
    expect(frame.removed).toBe(true);
    await workers[2]!.exited;
    expect(workers.every((worker) => worker.stopped)).toBe(true);
    sandbox.dispose();
  });

  it("starts nothing afterwards", async () => {
    const { sandbox, workers } = rig();
    const module = await sandbox.install(CONFORMANCE_PACKAGES.js);
    sandbox.dispose();
    await expect(sandbox.install(CONFORMANCE_PACKAGES.js)).rejects.toThrow(
      "The game sandbox is disposed",
    );
    expect(() => module.start(REPLAY.start, FONTS)).toThrow("The game sandbox is disposed");
    expect(workers).toHaveLength(2);
  });

  it("rejects an install that was still loading", async () => {
    const { sandbox, workers } = rig({ sandbox: { loadWatchdogMs: 60_000 } });
    const installed = sandbox.install(scriptPackage("for (;;) {}"));
    await expect.poll(() => workers.length).toBe(2);
    sandbox.dispose();
    await expect(installed).rejects.toThrow("The game sandbox is disposed");
    await workers[1]!.exited;
  });
});
