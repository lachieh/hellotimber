import { describe, expect, it } from "vite-plus/test";
import {
  GameScreen,
  encodeBase64,
  encodeFrame,
  parseGamePackage,
  type GameManifest,
} from "../src/index";

const MANIFEST: GameManifest = {
  sdk: 1,
  id: "tiny",
  name: "Tiny",
  splash: { frames: [encodeFrame(new GameScreen())], steps: [{ frame: 0, ms: 250 }] },
  menu: [{ kind: "play", slug: "new-game", label: "New game" }],
};
const JS = "(function (sdk) { return { manifest: {}, create() {} }; })";
const WASM = Uint8Array.of(0, 0x61, 0x73, 0x6d, 1, 0, 0, 0);

const jsPackage = { format: "nokia-game 1", manifest: MANIFEST, js: JS };
const wasmPackage = { format: "nokia-game 1", manifest: MANIFEST, wasm: encodeBase64(WASM) };

describe("parseGamePackage", () => {
  it("reads a JS package", () => {
    const parsed = parseGamePackage(jsPackage);
    expect(parsed).toEqual({ format: "nokia-game 1", manifest: MANIFEST, js: JS });
    expect(Object.isFrozen(parsed)).toBe(true);
    expect(Object.isFrozen(parsed.manifest)).toBe(true);
  });

  it("reads a Wasm package, decoding its bytes", () => {
    expect(parseGamePackage(wasmPackage)).toEqual({
      format: "nokia-game 1",
      manifest: MANIFEST,
      wasm: WASM,
    });
  });

  it("reads the JSON text of a package", () => {
    expect(parseGamePackage(JSON.stringify(jsPackage, null, 2))).toEqual(
      parseGamePackage(jsPackage),
    );
    expect(() => parseGamePackage("{ not json")).toThrow(
      "Invalid game package: expected JSON text",
    );
  });

  it.each([null, 7, [], undefined])("refuses %j", (value) => {
    expect(() => parseGamePackage(value)).toThrow("Invalid game package: expected an object");
  });

  it("requires the format nokia-game 1", () => {
    expect(() => parseGamePackage({ ...jsPackage, format: "nokia-game 2" })).toThrow(
      'Invalid game package: format: expected "nokia-game 1"',
    );
    expect(() => parseGamePackage({ manifest: MANIFEST, js: JS })).toThrow(
      'Invalid game package: format: expected "nokia-game 1"',
    );
  });

  it("requires exactly one of js and wasm", () => {
    expect(() => parseGamePackage({ format: "nokia-game 1", manifest: MANIFEST })).toThrow(
      "Invalid game package: expected exactly one of js and wasm",
    );
    expect(() => parseGamePackage({ ...jsPackage, wasm: encodeBase64(WASM) })).toThrow(
      "Invalid game package: expected exactly one of js and wasm",
    );
  });

  it("requires js to be a script and wasm to be base64 bytes", () => {
    expect(() => parseGamePackage({ ...jsPackage, js: 7 })).toThrow(
      "Invalid game package: js: expected the text of a script",
    );
    expect(() => parseGamePackage({ ...jsPackage, js: "" })).toThrow(
      "Invalid game package: js: expected the text of a script",
    );
    expect(() => parseGamePackage({ ...wasmPackage, wasm: "not base64!" })).toThrow(
      "Invalid game package: wasm: expected the base64 of a module",
    );
    expect(() => parseGamePackage({ ...wasmPackage, wasm: "" })).toThrow(
      "Invalid game package: wasm: expected the base64 of a module",
    );
    expect(() => parseGamePackage({ ...wasmPackage, wasm: [0, 97] })).toThrow(
      "Invalid game package: wasm: expected the base64 of a module",
    );
  });

  it("refuses a field it does not know", () => {
    expect(() => parseGamePackage({ ...jsPackage, icon: "x" })).toThrow(
      "Invalid game package: icon: expected no such field",
    );
  });

  it("validates the manifest", () => {
    expect(() => parseGamePackage({ ...jsPackage, manifest: { ...MANIFEST, id: "Tiny" } })).toThrow(
      "Invalid game manifest: id",
    );
    expect(() => parseGamePackage({ format: "nokia-game 1", js: JS })).toThrow(
      "Invalid game manifest: manifest: expected an object",
    );
  });

  it("has no size limit", () => {
    const large = { ...jsPackage, js: "x".repeat(8 * 1024 * 1024) };
    expect(parseGamePackage(large).manifest.id).toBe("tiny");
    expect(parseGamePackage(JSON.stringify(large)).manifest.id).toBe("tiny");
  });
});
