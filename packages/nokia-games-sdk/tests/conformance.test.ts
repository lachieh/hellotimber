import { readFileSync } from "node:fs";
import { MessageChannel, type MessagePort } from "node:worker_threads";
import { describe, expect, it } from "vite-plus/test";
import * as SDK from "../src/index";
import {
  CONFORMANCE_JS,
  CONFORMANCE_MANIFEST,
  CONFORMANCE_PACKAGES,
  CONFORMANCE_REPLAY,
  CONFORMANCE_WASM,
  checkRemoteReplay,
  checkReplay,
  localGame,
  parseGamePackage,
  parseReplay,
  recordReplay,
  remoteGameModule,
  sdk,
  serveGame,
  validateManifest,
  wasmGame,
  type GameDefinition,
  type GameFactory,
  type GamePort,
  type GameStart,
} from "../src/index";
import { CONFORMANCE_FILE, conformanceModule, evaluateScript } from "../scripts/conformance";

const replay = parseReplay(CONFORMANCE_REPLAY, "CONFORMANCE_REPLAY");
/** The script, evaluated as a sandbox would but in this realm, and called with the SDK. */
const fromJs: GameDefinition = (evaluateScript(CONFORMANCE_JS) as GameFactory)(sdk);
const fromWasm: GameDefinition = wasmGame(CONFORMANCE_MANIFEST, CONFORMANCE_WASM);

function startOf(overrides: Partial<GameStart> = {}): GameStart {
  return {
    mode: "",
    level: 1,
    choices: { step: 0 },
    seed: 7,
    topScore: 0,
    storage: new Uint8Array(0),
    ...overrides,
  };
}

describe("the conformance fixtures", () => {
  it("are what scripts/conformance.ts writes", () => {
    expect(readFileSync(CONFORMANCE_FILE, "utf8")).toBe(conformanceModule(SDK));
  });

  it("the script has no imports and nothing a sandbox compartment refuses", () => {
    expect(CONFORMANCE_JS).not.toMatch(/\bimport\b|\brequire\b|<!--|-->/);
  });

  it("the script is a factory that declares the manifest", () => {
    expect(fromJs.manifest).toEqual(CONFORMANCE_MANIFEST);
    expect(validateManifest(fromJs.manifest)).toEqual(CONFORMANCE_MANIFEST);
  });

  it("the module imports the whole ABI", () => {
    const module = new WebAssembly.Module(CONFORMANCE_WASM as Uint8Array<ArrayBuffer>);
    expect(
      WebAssembly.Module.imports(module)
        .map((entry) => `${entry.module}.${entry.name}`)
        .sort(),
    ).toEqual(
      [
        "choice",
        "level",
        "load",
        "memory",
        "mode",
        "notes",
        "over",
        "random",
        "save",
        "sound",
        "top_score",
        "vibrate",
      ].map((name) => `nokia.${name}`),
    );
  });

  it("both forms are packages", () => {
    expect(parseGamePackage(CONFORMANCE_PACKAGES.js)).toEqual({
      format: "nokia-game 1",
      manifest: CONFORMANCE_MANIFEST,
      js: CONFORMANCE_JS,
    });
    expect(parseGamePackage(CONFORMANCE_PACKAGES.wasm)).toEqual({
      format: "nokia-game 1",
      manifest: CONFORMANCE_MANIFEST,
      wasm: CONFORMANCE_WASM,
    });
    expect(parseGamePackage(JSON.stringify(CONFORMANCE_PACKAGES.wasm)).wasm).toEqual(
      CONFORMANCE_WASM,
    );
  });

  it("the replay uses every effect, a hold, a pause and a wake the host raises", () => {
    expect(replay.game).toBe("conformance");
    expect(replay.effects.map((effect) => effect.kind)).toEqual([
      "sound",
      "sound",
      "vibrate",
      "save",
      "sound",
      "sound",
      "vibrate",
      "over",
    ]);
    expect(replay.effects.at(-1)).toEqual({ kind: "over", at: 3000, score: 57 });
    expect(replay.input.filter((key) => key.key === "8")).toEqual([
      { at: 900, key: "8", down: true },
      { at: 1100, key: "8", down: false },
    ]);
    expect(replay.start.storage).toEqual(Uint8Array.of(5));
  });
});

describe.each([
  ["the script", fromJs],
  ["the Wasm module", fromWasm],
])("%s", (_name, definition) => {
  it.each([undefined, 1, 17])("passes CONFORMANCE_REPLAY (advanceMs %s)", (advanceMs) => {
    expect(checkReplay(localGame(definition), replay, { advanceMs })).toBeUndefined();
  });

  it("passes CONFORMANCE_REPLAY through a remote session", async () => {
    const gamePort = (port: MessagePort): GamePort => {
      const adapted: GamePort = {
        postMessage: (message, transfer) => port.postMessage(message, transfer),
        onmessage: null,
      };
      port.on("message", (data: unknown) => adapted.onmessage?.({ data }));
      return adapted;
    };
    const module = remoteGameModule(CONFORMANCE_MANIFEST, () => {
      const { port1, port2 } = new MessageChannel();
      serveGame(gamePort(port2), () => definition);
      return {
        port: gamePort(port1),
        terminate() {
          port1.close();
          port2.close();
        },
      };
    });
    expect(await checkRemoteReplay(module, replay)).toBeUndefined();
  });

  it("fails a replay that is not what the game does", () => {
    const edited = { ...replay, start: { ...replay.start, seed: replay.start.seed + 1 } };
    expect(checkReplay(localGame(definition), edited)).toMatchObject({ at: 0 });
  });
});

describe("the script and the Wasm module are one game", () => {
  const sessions: [string, GameStart, string, number][] = [
    ["a full game", startOf(), "50:5 60:5 70:5 900:8+ 2500:8- 4000:6 5990:2", 7000],
    [
      "level 9, ten a step, a top score and saved bytes",
      startOf({ level: 9, choices: { step: 1 }, topScore: 30, storage: Uint8Array.of(200, 1) }),
      "10:9 20:5 30:3 40:4 50:6 550:9 551:1",
      2000,
    ],
    ["ended with a score", startOf({ seed: 99 }), "120:5 240:5 300:*", 1000],
    ["ended without a score", startOf({ mode: "quick" }), "120:5 300:#", 1000],
    [
      "paused past its end, then resumed",
      startOf({ mode: "quick" }),
      "500:0 3500:1 3600:2 3700:5 3800:#",
      5000,
    ],
    [
      "the marker wraps both ways",
      startOf(),
      `${"10:up ".repeat(14)}${"20:down ".repeat(40)}`,
      100,
    ],
    [
      "wakes asked for at once",
      startOf({ level: 9 }),
      "100:7 105:7 110:7 115:7 120:7 125:7 130:0 130:7 131:7",
      400,
    ],
    [
      "a mode and a choice the manifest does not have",
      startOf({ mode: "x", choices: {} }),
      "5:5",
      50,
    ],
    [
      "every key, twice",
      startOf(),
      "1:0 2:1 3:2 4:3 5:4 6:5 7:6 8:7 9:8 10:9 11:up 12:down 13:0 14:1 15:2 16:3 17:4 18:5 19:6 20:7 21:8 22:9 23:up 24:down 25:# 26:*",
      100,
    ],
  ];

  it.each(sessions)("%s", (_name, start, input, until) => {
    const recorded = recordReplay(localGame(fromJs), start, input.trim(), until);
    expect(recorded.frames.length).toBeGreaterThan(0);
    expect(checkReplay(localGame(fromWasm), recorded)).toBeUndefined();
    expect(checkReplay(localGame(fromWasm), recorded, { advanceMs: 7 })).toBeUndefined();
    // And the other way round, so that neither is only a subset of the other.
    expect(recordReplay(localGame(fromWasm), start, input.trim(), until)).toEqual(recorded);
  });
});
