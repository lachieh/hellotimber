import { readFileSync } from "node:fs";
import { MessageChannel, type MessagePort } from "node:worker_threads";
import * as sdk from "@hellotimber/nokia-games-sdk";
import {
  checkRemoteReplay,
  checkReplay,
  localGame,
  parseGamePackage,
  parseReplay,
  remoteGameModule,
  serializeReplay,
  serveGame,
  wasmGame,
  type GamePort,
  type ReplayMismatch,
} from "@hellotimber/nokia-games-sdk";
import { describe, expect, it } from "vite-plus/test";
import { E1M1_REPLAY, REPLAY_COMMAND, recordSource } from "../scripts/replay.ts";
import { parseKeys } from "../scripts/session.ts";
import { DOOM_MANIFEST, DOOM_PACKAGE_URL } from "../src/index.ts";
import { BUILT, doomWasm, suiteName } from "./support/doom.ts";

const FILE = "replays/e1m1.replay";
const text = readFileSync(E1M1_REPLAY.file, "utf8");
const replay = parseReplay(text, FILE);

/** What to do when the golden and the module part: almost always, record the golden again. */
const STALE = [
  `${FILE} is not what the built module does.`,
  "If the module was meant to change (the LCD's constants, the HUD, the keys, the sound),",
  `record the golden again, read its diff and commit it:  ${REPLAY_COMMAND}`,
  "If dist/ is older than platform/, build first:  mise exec -- vp run @hellotimber/nokia-doom#build",
].join("\n");

function expectReplayed(mismatch: ReplayMismatch | undefined): void {
  if (mismatch !== undefined) throw new Error(`${mismatch.message}\n\n${STALE}`);
}

describe("the committed replay", () => {
  it("is a canonical game-replay 1 file of the session scripts/replay.ts plays", () => {
    expect(serializeReplay(replay)).toBe(text);
    expect(replay.game).toBe(DOOM_MANIFEST.id);
    expect(replay.start).toEqual(E1M1_REPLAY.start);
    expect(replay.input).toEqual(parseKeys(E1M1_REPLAY.keys.join(" ")));
    expect(replay.until).toBe(E1M1_REPLAY.until);
    expect(replay.note).toBe(E1M1_REPLAY.note);
  });

  it("holds 30 s of play: sounds, no end, a frame every 10 s, and stays small enough to read", () => {
    expect(replay.until).toBe(30_000);
    expect(replay.effects.length).toBeGreaterThan(20);
    expect(replay.effects.every((effect) => effect.kind === "sound")).toBe(true);
    expect(replay.frames.map((frame) => frame.at)).toEqual([0, 10_000, 20_000, 30_000]);
    expect(Buffer.byteLength(text)).toBeLessThan(64 * 1024);
  });
});

describe.skipIf(!BUILT)(suiteName("the replay on the built module"), () => {
  const module = () => localGame(wasmGame(DOOM_MANIFEST, doomWasm()));

  it("passes checkReplay", () => {
    expectReplayed(checkReplay(module(), replay));
  });

  it("passes with extra calls between the tics, which change nothing", () => {
    expectReplayed(checkReplay(module(), replay, { advanceMs: 17 }));
  });

  it("is the text recording() gives for the script's keys", () => {
    const recorded = recordSource(sdk, module(), E1M1_REPLAY);
    if (recorded !== text) throw new Error(STALE);
  });

  it("fails when the game does something else", () => {
    const other = { ...replay, start: { ...replay.start, level: 1 } };
    expect(checkReplay(module(), other)).toBeDefined();
  });

  it("passes in a worker's place: the package through serveGame and a MessageChannel", async () => {
    const gamePort = (port: MessagePort): GamePort => {
      const adapted: GamePort = {
        postMessage: (message, transfer) => port.postMessage(message, transfer),
        onmessage: null,
      };
      port.on("message", (data: unknown) => adapted.onmessage?.({ data }));
      return adapted;
    };
    // The host sends the package as it has it, as text; the worker's side checks and compiles it.
    const packageText = readFileSync(DOOM_PACKAGE_URL, "utf8");
    const remote = remoteGameModule(
      parseGamePackage(packageText).manifest,
      () => {
        const { port1, port2 } = new MessageChannel();
        serveGame(gamePort(port2), (data) => {
          const parsed = parseGamePackage(data);
          return wasmGame(parsed.manifest, parsed.wasm!);
        });
        return {
          port: gamePort(port1),
          terminate() {
            port1.close();
            port2.close();
          },
        };
      },
      { package: packageText },
    );
    expectReplayed(await checkRemoteReplay(remote, replay));
  }, 60_000);
});
