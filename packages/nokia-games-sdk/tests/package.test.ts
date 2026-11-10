import { describe, expect, it } from "vite-plus/test";
import {
  GameScreen,
  MAX_PACKAGE_BYTES,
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

  describe("the package size limit", () => {
    /** A package whose compact JSON is exactly `bytes` long. */
    function sized(
      bytes: number,
      filler = "x",
    ): { format: string; manifest: GameManifest; js: string } {
      const base = JSON.stringify({ ...jsPackage, js: "" }).length;
      return { ...jsPackage, js: filler.repeat((bytes - base) / filler.length) };
    }

    it("accepts 512 KB and refuses one byte more", () => {
      const most = sized(MAX_PACKAGE_BYTES);
      expect(JSON.stringify(most).length).toBe(MAX_PACKAGE_BYTES);
      expect(parseGamePackage(most).manifest.id).toBe("tiny");
      expect(parseGamePackage(JSON.stringify(most)).manifest.id).toBe("tiny");
      const over = sized(MAX_PACKAGE_BYTES + 1);
      const message = `Invalid game package: ${MAX_PACKAGE_BYTES + 1} bytes; a package holds at most ${MAX_PACKAGE_BYTES}`;
      expect(() => parseGamePackage(over)).toThrow(message);
      expect(() => parseGamePackage(JSON.stringify(over))).toThrow(message);
    });

    it("counts bytes of UTF-8, not characters", () => {
      // "é" is two bytes, "€" three and "😀" four (two UTF-16 units).
      const base = JSON.stringify({ ...jsPackage, js: "" }).length;
      for (const [filler, width] of [
        ["é", 2],
        ["€", 3],
        ["😀", 4],
      ] as const) {
        const count = Math.floor((MAX_PACKAGE_BYTES - base) / width) + 1;
        const value = { ...jsPackage, js: filler.repeat(count) };
        expect(JSON.stringify(value).length).toBeLessThan(MAX_PACKAGE_BYTES);
        expect(() => parseGamePackage(value)).toThrow(/^Invalid game package: \d+ bytes; /);
        expect(parseGamePackage({ ...jsPackage, js: filler.repeat(count - 1) }).manifest.id).toBe(
          "tiny",
        );
      }
    });

    it("measures text as it was given", () => {
      const padded = `${" ".repeat(MAX_PACKAGE_BYTES)}${JSON.stringify(jsPackage)}`;
      expect(() => parseGamePackage(padded)).toThrow(/^Invalid game package: \d+ bytes; /);
    });

    it("refuses a value that is not JSON data", () => {
      const cyclic: Record<string, unknown> = { ...jsPackage };
      cyclic.manifest = cyclic;
      expect(() => parseGamePackage(cyclic)).toThrow("Invalid game package: expected JSON data");
    });
  });
});
