import { parseGamePackage, validateManifest } from "@heywood.dev/nokia-games-sdk";
import { encodeBase64 } from "@heywood.dev/nokia-games-sdk";
import { describe, expect, it } from "vite-plus/test";
import {
  ENGINE,
  ENGINE_UNITS,
  WAD,
  packageText,
  splashModule,
  units,
  wadProblem,
} from "../scripts/build.ts";
import { sampled } from "../scripts/frames.ts";
import { LCD_HEIGHT, LCD_WIDTH, framePng } from "../scripts/png.ts";
import { parseKeys } from "../scripts/session.ts";
import { DOOM_INSTRUCTIONS, DOOM_MANIFEST, DOOM_MAPS, doomSplash } from "../src/index.ts";
import { SPLASH_FRAMES } from "../src/splash.generated.ts";

describe("DOOM_MANIFEST", () => {
  it("is a valid manifest", () => {
    expect(validateManifest(DOOM_MANIFEST)).toEqual(DOOM_MANIFEST);
  });

  it("is Doom, with its five skills as the level", () => {
    expect(DOOM_MANIFEST.id).toBe("doom");
    expect(DOOM_MANIFEST.name).toBe("DOOM");
    expect(DOOM_MANIFEST.level).toEqual({ max: 5, initial: 3 });
  });

  it("has the shell's game menu: New game, Level, Map, Top score, Instructions", () => {
    expect(DOOM_MANIFEST.menu.map((item) => item.kind)).toEqual([
      "play",
      "level",
      "choice",
      "top-score",
      "instructions",
    ]);
    expect(DOOM_MANIFEST.menu[0]).toEqual({ kind: "play", slug: "new-game", label: "New game" });
  });

  it("offers the episode's nine maps as its one choice, E1M1 first", () => {
    // The module reads `nokia.choice(0)`: the first choice item is the map.
    const choices = DOOM_MANIFEST.menu.filter((item) => item.kind === "choice");
    expect(choices).toEqual([
      { kind: "choice", slug: "map", label: "Map", options: DOOM_MAPS, initial: 0 },
    ]);
    expect(DOOM_MAPS).toEqual([
      "E1M1",
      "E1M2",
      "E1M3",
      "E1M4",
      "E1M5",
      "E1M6",
      "E1M7",
      "E1M8",
      "E1M9",
    ]);
  });

  it("suspends on Navi and C, keeps a top score and saves nothing", () => {
    expect(DOOM_MANIFEST.suspend).toBe(true);
    expect(DOOM_MANIFEST.scores).not.toBe(false);
    expect(DOOM_MANIFEST.storageBytes).toBe(0);
  });

  it("names every key of the game in its instructions", () => {
    const pages = DOOM_MANIFEST.menu.find((item) => item.kind === "instructions")!.pages;
    expect(pages).toBe(DOOM_INSTRUCTIONS);
    const text = pages.join(" ");
    for (const key of ["2", "8", "4", "6", "1", "3", "5", "0", "#", "*", "scroll keys"]) {
      expect(text).toContain(key);
    }
    // Plain words that wrap: no line breaks to depend on, and short enough for one screen.
    for (const page of pages) {
      expect(page).not.toContain("\n");
      expect(page.length).toBeLessThanOrEqual(56);
    }
  });

  it("shows the committed title frame as its splash", () => {
    expect(DOOM_MANIFEST.splash).toEqual(doomSplash(SPLASH_FRAMES));
    expect(DOOM_MANIFEST.splash.steps).toEqual([{ frame: 0, ms: 3000 }]);
    expect(SPLASH_FRAMES).toHaveLength(1);
    const frame = Buffer.from(SPLASH_FRAMES[0]!, "base64");
    expect(frame).toHaveLength(504);
    // A picture: neither blank nor solid.
    const ink = frame.reduce((sum, byte) => sum + byte.toString(2).replaceAll("0", "").length, 0);
    expect(ink).toBeGreaterThan(400);
    expect(ink).toBeLessThan(84 * 48 - 400);
  });
});

describe("splashModule", () => {
  it("writes the frames as the module the manifest imports", () => {
    expect(splashModule(["QUJD", "REVG"])).toMatch(
      /^(\/\/ .*\n)+export const SPLASH_FRAMES: readonly string\[\] = \[\n {2}"QUJD",\n {2}"REVG",\n\];\n$/,
    );
  });
});

describe("the build's inputs", () => {
  it("pins the engine by commit and the WAD by length and SHA-256", () => {
    expect(ENGINE.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(WAD.bytes).toBe(4_196_020);
    expect(WAD.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses a WAD of another length, or of the right length and other bytes", () => {
    expect(wadProblem(new Uint8Array(10))).toBe("it has 10 bytes, not 4196020");
    expect(wadProblem(new Uint8Array(WAD.bytes))).toMatch(/^its SHA-256 is [0-9a-f]{64}, not /);
  });

  it("compiles each engine file once and gives each unit its own object", () => {
    const all = units(["platform/abi.c", "platform/libc/stdio.c", "platform/libc/wad.c"]);
    expect(new Set(ENGINE_UNITS).size).toBe(ENGINE_UNITS.length);
    expect(all).toHaveLength(ENGINE_UNITS.length + 3);
    expect(new Set(all.map((unit) => unit.object)).size).toBe(all.length);
  });

  it("leaves out the engine's sound interface: platform/sound.c is it", () => {
    expect(ENGINE_UNITS).not.toContain("i_sound");
    expect(ENGINE_UNITS).toContain("s_sound");
  });

  it("silences the engine's warnings and fails on ours", () => {
    const all = units(["platform/abi.c", "platform/libc/stdio.c", "platform/libc/wad.c"]);
    const flags = (source: string): readonly string[] =>
      all.find((unit) => unit.source.endsWith(source))!.flags;
    expect(flags("/d_main.c")).toContain("-w");
    expect(flags("platform/abi.c")).toContain("-Werror");
    expect(flags("platform/abi.c")).not.toContain("-fno-builtin");
    expect(flags("platform/libc/stdio.c")).toContain("-fno-builtin");
  });

  it("recompiles the WAD's unit when the WAD changes", () => {
    const wad = units(["platform/libc/wad.c"]).at(-1)!;
    expect(wad.inputs).toEqual([".cache/doom1.wad"]);
  });
});

describe("packageText", () => {
  it("is a nokia-game 1 package the SDK parses back to the same module", () => {
    const wasm = Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0);
    const parsed = parseGamePackage(packageText(DOOM_MANIFEST, wasm, encodeBase64));
    expect(parsed.manifest).toEqual(DOOM_MANIFEST);
    expect(parsed.wasm).toEqual(wasm);
  });
});

describe("parseKeys", () => {
  it("reads taps and holds", () => {
    expect(parseKeys("400:6 2600:up+ 2750:up-")).toEqual([
      { at: 400, key: "6", down: true },
      { at: 400, key: "6", down: false },
      { at: 2600, key: "up", down: true },
      { at: 2750, key: "up", down: false },
    ]);
    expect(parseKeys("")).toEqual([]);
  });

  it("refuses a key that is none, and a time that goes back", () => {
    expect(() => parseKeys("400:x")).toThrow('"400:x" is not a key');
    expect(() => parseKeys("400:6 300:5")).toThrow("300:5 is earlier than the key before it");
  });
});

describe("sampled", () => {
  const frame = (at: number) => ({ at, frame: Uint8Array.of(at) });

  it("picks the frame standing at each step, once", () => {
    const frames = [frame(0), frame(40), frame(90), frame(260)];
    expect(sampled(frames, 100, 300).map((picked) => picked.at)).toEqual([0, 90, 260]);
  });

  it("picks nothing before the first frame", () => {
    expect(sampled([frame(150)], 100, 200).map((picked) => picked.at)).toEqual([150]);
    expect(sampled([], 100, 200)).toEqual([]);
  });
});

describe("framePng", () => {
  const sizeOf = (png: Uint8Array): [number, number] => {
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    return [view.getUint32(16), view.getUint32(20)];
  };

  it("is a PNG of the LCD's size times the scale", () => {
    const png = framePng(new Uint8Array(504), 4);
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(sizeOf(png)).toEqual([LCD_WIDTH * 4, LCD_HEIGHT * 4]);
    expect(sizeOf(framePng(new Uint8Array(504)))).toEqual([LCD_WIDTH, LCD_HEIGHT]);
  });

  it("differs for a different frame, and refuses a scale that is none", () => {
    const inked = new Uint8Array(504);
    inked[0] = 0x80;
    expect(framePng(inked)).not.toEqual(framePng(new Uint8Array(504)));
    expect(() => framePng(inked, 0)).toThrow("scale 0 is not 1 or more");
  });
});
