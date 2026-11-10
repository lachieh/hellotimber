import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  CONFORMANCE_MANIFEST,
  CONFORMANCE_PACKAGES,
  CONFORMANCE_REPLAY,
  CONFORMANCE_WASM,
  GAME_PACKAGE_FORMAT,
  MIN_WAKE_MS,
  checkRemoteReplay,
  parseReplay,
  remoteGameModule,
} from "@hellotimber/nokia-games-sdk";
import { WORKER_RUNTIME_FILE, workerRuntimeModule } from "../scripts/bundle-worker";
import { SES_SOURCE } from "../src/generated/ses-source";
import { WORKER_RUNTIME } from "../src/generated/worker-runtime";
import { GAME_WORKER_SOURCE } from "../src/worker-source";
import { HOSTILE_MANIFEST, gamePackage, observe, said, startInWorker } from "./support/hostile";
import { closeNodeWorkers, connectNodeWorker } from "./support/node-worker";

afterEach(closeNodeWorkers);

/** The conformance replay through a worker thread that runs the sandbox's worker script. */
function conformance(pkg: unknown, replay = CONFORMANCE_REPLAY) {
  const module = remoteGameModule(
    CONFORMANCE_MANIFEST,
    () => connectNodeWorker(GAME_WORKER_SOURCE),
    { package: pkg },
  );
  return checkRemoteReplay(module, parseReplay(replay));
}

describe("the generated worker runtime", () => {
  it("is what scripts/bundle-worker.ts writes from the sources", async () => {
    expect(readFileSync(WORKER_RUNTIME_FILE, "utf8")).toBe(await workerRuntimeModule());
  });

  it("is a classic script with no import and no path of this checkout", () => {
    expect(WORKER_RUNTIME.startsWith("var NokiaGameWorker = (function(")).toBe(true);
    expect(WORKER_RUNTIME).not.toMatch(/\b(?:import|require)\s*\(|^\s*(?:import|export)\s/m);
    expect(WORKER_RUNTIME).not.toContain(process.cwd());
  });

  it("follows the SES shim in the worker's script, with the bootstrap last", () => {
    expect(GAME_WORKER_SOURCE.startsWith(`${SES_SOURCE}\n${WORKER_RUNTIME}\n`)).toBe(true);
    expect(GAME_WORKER_SOURCE.slice(SES_SOURCE.length + WORKER_RUNTIME.length + 2)).toBe(
      `addEventListener("message", function (event) {
  if (event.data && event.data.port) NokiaGameWorker.startGameWorker(event.data.port);
});
`,
    );
  });
});

describe("the game worker", () => {
  it("plays the conformance replay from the script package", async () => {
    expect(await conformance(CONFORMANCE_PACKAGES.js)).toBeUndefined();
  });

  it("plays the conformance replay from the Wasm package", async () => {
    expect(await conformance(CONFORMANCE_PACKAGES.wasm)).toBeUndefined();
  });

  it("plays it from a package as JSON text, and from one with the module as bytes", async () => {
    expect(await conformance(JSON.stringify(CONFORMANCE_PACKAGES.wasm))).toBeUndefined();
    const bytes = {
      format: GAME_PACKAGE_FORMAT,
      manifest: CONFORMANCE_MANIFEST,
      wasm: CONFORMANCE_WASM,
    };
    expect(await conformance(bytes)).toBeUndefined();
    // The host's copy is still whole: the package was cloned for the worker, not moved.
    expect(CONFORMANCE_WASM.length).toBeGreaterThan(0);
  });

  it("reports a replay the game does not play", async () => {
    // Another seed sends the marker to other columns than the recorded frames show.
    const other = CONFORMANCE_REPLAY.replace("seed: 44530", "seed: 44531");
    expect(other).not.toBe(CONFORMANCE_REPLAY);
    expect(await conformance(CONFORMANCE_PACKAGES.js, other)).toBeDefined();
  });

  it("refuses a package that is not valid", async () => {
    const head = { format: GAME_PACKAGE_FORMAT, manifest: HOSTILE_MANIFEST };
    expect(await observe({ ...head, js: "" })).toMatch(/^failure: game: Invalid game package: js/);
    expect(await observe({ ...head, wasm: Uint8Array.of(1), js: "1" })).toBe(
      "failure: game: Invalid game package: expected exactly one of js and wasm",
    );
    expect(await observe({ ...head, wasm: Uint8Array.of(1), more: 1 })).toBe(
      "failure: game: Invalid game package: more: no such field",
    );
    expect(await observe({ ...head, format: "nokia-game 2", wasm: Uint8Array.of(1) })).toBe(
      'failure: game: Invalid game package: format: expected "nokia-game 1"',
    );
    expect(await observe({ ...head, wasm: Uint8Array.of(1, 2, 3) })).toMatch(
      /^failure: game: Invalid game module/,
    );
    expect(await observe(undefined)).toMatch(/^failure: game: Invalid game package/);
  });

  it("wakes a game that asks for 0 ms once per MIN_WAKE_MS, and still answers a key", async () => {
    const { session } = startInWorker(
      gamePackage(`{
        times: [],
        update(now) { this.times.push(now); return 0; },
        keyDown() {
          const gaps = this.times.slice(1).map((at, index) => at - this.times[index]);
          say(ctx, [this.times.length, Math.min(...gaps), Math.max(...gaps), this.times.at(-1)].join(" "));
        },
        draw() {},
      }`),
    );
    await session.settled();
    expect(session.wake()).toBe(MIN_WAKE_MS);
    session.advance(1000);
    await session.settled();
    expect(session.wake()).toBe(1000 + MIN_WAKE_MS);
    session.keyDown("5", 1005);
    await session.settled();
    // update(0), then one wake every 10 ms up to 1000: 101 calls for a second of session time.
    expect(said(session)).toEqual(["101 10 10 1000"]);
    expect(session.failure).toBeUndefined();
    session.dispose();
  });
});
