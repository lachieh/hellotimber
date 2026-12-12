import { existsSync, readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  GAME_DIGITS,
  WATCHDOG_MS,
  localGame,
  parseGamePackage,
  wasmGame,
} from "@heywood.dev/nokia-games-sdk";
import { describe, expect, it } from "vite-plus/test";
import { splashFrames } from "../scripts/build.ts";
import { DEFAULT_START, parseKeys, playSession, type SessionFrame } from "../scripts/session.ts";
import { DOOM_MANIFEST, DOOM_PACKAGE_URL, DOOM_WASM_URL } from "../src/index.ts";
import { SPLASH_FRAMES } from "../src/splash.generated.ts";

// The module holds the WAD, so it is built, not committed (plan 34 D5).
const built = existsSync(DOOM_WASM_URL);
const suite = built
  ? "the built module"
  : "the built module (skipped: dist/doom.wasm is absent; run `vp run @heywood.dev/nokia-doom#build`)";

const FONTS = { game: GAME_DIGITS };
/** Forward, a turn, two shots, forward again, a turn back, and use. */
const KEYS = "1000:2+ 3000:2- 3200:6+ 4200:6- 4400:5 5000:5 5500:2+ 8000:2- 8200:4+ 9000:4- 9500:0";

describe.skipIf(!built)(suite, () => {
  const wasm = built ? new Uint8Array(readFileSync(DOOM_WASM_URL)) : new Uint8Array(0);
  const game = () => localGame(wasmGame(DOOM_MANIFEST, wasm));
  const play = (keys: string, until: number, level = 3): SessionFrame[] =>
    playSession(game(), { ...DEFAULT_START, level }, parseKeys(keys), until, FONTS);

  /** The engine's own startup lines, from a session started at `level`. */
  function startupLog(level: number): string {
    const instance = new WebAssembly.Instance(new WebAssembly.Module(wasm), {
      nokia: { level: () => level, choice: () => -1, notes() {}, over() {} },
    });
    const exports = instance.exports as unknown as {
      memory: WebAssembly.Memory;
      update(now: number): number;
      debug_log(): number;
    };
    exports.update(0);
    const memory = new Uint8Array(exports.memory.buffer);
    const start = exports.debug_log();
    return new TextDecoder().decode(memory.subarray(start, memory.indexOf(0, start)));
  }

  it("is an ABI v1 module: wasmGame accepts it", () => {
    expect(() => wasmGame(DOOM_MANIFEST, wasm)).not.toThrow();
  });

  it("imports nothing but nokia.* functions and exports its memory and the four calls", () => {
    const module = new WebAssembly.Module(wasm);
    for (const entry of WebAssembly.Module.imports(module)) {
      expect(entry).toMatchObject({ module: "nokia", kind: "function" });
    }
    const exported = WebAssembly.Module.exports(module).map((entry) => entry.name);
    expect(exported).toEqual(
      expect.arrayContaining(["memory", "update", "key_down", "key_up", "draw"]),
    );
  });

  it("holds no debug sections and no path of this checkout: another checkout builds the same bytes", () => {
    const module = new WebAssembly.Module(wasm);
    for (const section of ["info", "line", "str", "abbrev", "loc", "ranges"]) {
      expect(WebAssembly.Module.customSections(module, `.debug_${section}`)).toEqual([]);
    }
    // The package's directory, and so every directory above it.
    const root = fileURLToPath(new URL("..", import.meta.url)).replace(/[\\/]$/, "");
    expect(Buffer.from(wasm).includes(root)).toBe(false);
    expect(Buffer.from(wasm).includes(realpathSync(root))).toBe(false);
  });

  it("is the module of the built package", () => {
    const parsed = parseGamePackage(readFileSync(DOOM_PACKAGE_URL, "utf8"));
    expect(parsed.manifest).toEqual(DOOM_MANIFEST);
    // Compared as buffers: the matcher walks 5.7 MB an element at a time.
    expect(Buffer.compare(parsed.wasm!, wasm)).toBe(0);
  });

  it("has the committed splash: the title picture through this module's LCD conversion", () => {
    // After a change to the conversion, the build rewrites src/splash.generated.ts: commit it.
    expect(splashFrames(wasm, (bytes) => Buffer.from(bytes).toString("base64"))).toEqual(
      SPLASH_FRAMES,
    );
  });

  it("starts the engine inside the play watchdog and draws a first frame", () => {
    const started = performance.now();
    const session = game().start(DEFAULT_START, FONTS);
    expect(performance.now() - started).toBeLessThan(WATCHDOG_MS.play);
    expect(session.failure).toBeUndefined();
    const frame = session.frame()!;
    expect(frame).toHaveLength(504);
    // A view of a room, neither blank nor solid.
    const ink = frame.reduce((sum, byte) => sum + byte.toString(2).replaceAll("0", "").length, 0);
    expect(ink).toBeGreaterThan(400);
    expect(ink).toBeLessThan(84 * 48 - 400);
    session.dispose();
  });

  it("starts E1M1 at the skill of the level", () => {
    expect(startupLog(3)).toContain("startskill 2  deathmatch: 0  startmap: 1  startepisode: 1");
    expect(startupLog(1)).toContain("startskill 0  deathmatch: 0  startmap: 1  startepisode: 1");
    expect(startupLog(5)).toContain("startskill 4  deathmatch: 0  startmap: 1  startepisode: 1");
  });

  it("asks for each tic at its session time: tic n at ceil(n * 1000 / 35) ms", () => {
    const session = game().start(DEFAULT_START, FONTS);
    const wakes: number[] = [];
    for (let i = 0; i < 36; i++) {
      const wake = session.wake()!;
      wakes.push(wake);
      session.advance(wake);
    }
    expect(wakes.slice(0, 7)).toEqual([29, 58, 86, 115, 143, 172, 200]);
    expect(wakes.at(-2)).toBe(1000);
    expect(wakes).toEqual(wakes.map((_, i) => Math.ceil(((i + 1) * 1000) / 35)));
    expect(session.failure).toBeUndefined();
    session.dispose();
  });

  it("runs the tics that are due when the host is late, and no more", () => {
    // 350 tics are due by 10 000 ms however the host gets there: the frames then match.
    const late = game().start(DEFAULT_START, FONTS);
    late.advance(10_000);
    const stepped = game().start(DEFAULT_START, FONTS);
    for (let wake = stepped.wake()!; wake <= 10_000; wake = stepped.wake()!) stepped.advance(wake);
    expect(late.failure).toBeUndefined();
    expect(late.wake()).toBe(stepped.wake());
    expect(late.frame()).toEqual(stepped.frame());
    late.dispose();
    stepped.dispose();
  });

  it("runs 10 s of session time with keys, and its frames change", () => {
    const frames = play(KEYS, 10_000);
    expect(frames.length).toBeGreaterThan(100);
    expect(new Set(frames.map((frame) => frame.frame.join())).size).toBeGreaterThan(100);
    expect(frames.at(-1)!.at).toBeLessThanOrEqual(10_000);
  });

  it("gives identical frames at identical times for the same keys", () => {
    expect(play(KEYS, 10_000)).toEqual(play(KEYS, 10_000));
  });

  it("moves the player with the keys", () => {
    const still = play("", 4000).at(-1)!.frame;
    const walked = play("1000:2+ 3000:2-", 4000).at(-1)!.frame;
    expect(walked).not.toEqual(still);
  });
});
