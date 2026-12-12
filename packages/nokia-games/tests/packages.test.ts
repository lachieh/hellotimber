import { readdirSync, readFileSync } from "node:fs";
import {
  checkReplay,
  encodeBase64,
  localGame,
  parseGamePackage,
  parseReplay,
  sdk,
  type GameFactory,
} from "@heywood.dev/nokia-games-sdk";
import { describe, expect, it } from "vite-plus/test";
import {
  DOT_MODULE_FILE,
  DOT_REPLAY_FILE,
  DOT_SPLASH_FILE,
  PACKAGE_2048_FILE,
  PACKAGE_DOT_FILE,
  PACKAGE_ROOT,
  dotManifest,
  exportedFiles,
  parseSplash,
} from "../scripts/export-packages";
import { GOLDENS_DIR, splashText } from "../scripts/record-replays";
import { EXAMPLE_PACKAGES, dotWasm, game2048 } from "../src/index";

const read = (path: string): string => readFileSync(PACKAGE_ROOT + path, "utf8");

/** A script's value: what a sandbox compartment's `evaluate` gives, here without a sandbox. */
function evaluateScript(source: string): unknown {
  return (0, eval)(source);
}

describe("the generated files", () => {
  it("are what the export script writes", async () => {
    const written = await exportedFiles();
    expect([...written.keys()]).toEqual([
      PACKAGE_2048_FILE,
      PACKAGE_DOT_FILE,
      DOT_MODULE_FILE,
      DOT_REPLAY_FILE,
    ]);
    for (const [path, text] of written) expect(read(path), path).toBe(text);
  });

  it("are the only packages in examples/", () => {
    const files = readdirSync(`${PACKAGE_ROOT}examples`).filter((name) => name.endsWith(".json"));
    expect(files.sort()).toEqual(["2048.nokia-game.json", "dot.nokia-game.json"]);
  });
});

describe("EXAMPLE_PACKAGES", () => {
  it("holds the files of examples/", () => {
    expect(EXAMPLE_PACKAGES["2048"]).toEqual(JSON.parse(read(PACKAGE_2048_FILE)));
    expect(EXAMPLE_PACKAGES.dot).toEqual(JSON.parse(read(PACKAGE_DOT_FILE)));
  });

  it("parses, as data and as the file's text", () => {
    const js = parseGamePackage(EXAMPLE_PACKAGES["2048"]);
    expect(js.manifest).toEqual(game2048.manifest);
    expect(js.wasm).toBeUndefined();
    expect(parseGamePackage(read(PACKAGE_2048_FILE))).toEqual(js);

    const wasm = parseGamePackage(EXAMPLE_PACKAGES.dot);
    expect(wasm.manifest).toEqual(dotManifest());
    expect(wasm.js).toBeUndefined();
    expect(encodeBase64(wasm.wasm!)).toBe(encodeBase64(dotWasm));
    expect(parseGamePackage(read(PACKAGE_DOT_FILE))).toEqual(wasm);
  });
});

describe("the 2048 package's script", () => {
  const { js } = parseGamePackage(EXAMPLE_PACKAGES["2048"]);
  const script = js!;
  const factory = evaluateScript(script) as GameFactory;

  it("has no import, no require and no SDK path", () => {
    expect(script).not.toMatch(/\bimport\b/);
    expect(script).not.toMatch(/\brequire\b/);
    expect(script).not.toMatch(/@heywood\.dev|nokia-games-sdk|node_modules/);
  });

  it("holds nothing a SES compartment refuses to evaluate", () => {
    // SES_IMPORT_REJECTED is the first test's; these are SES_HTML_COMMENT_REJECTED and
    // SES_EVAL_REJECTED, which match text even in a comment or a string.
    expect(script).not.toMatch(/<!--|-->/);
    expect(script).not.toMatch(/\beval\s*\(/);
  });

  it("evaluates to a factory and leaves no global behind", () => {
    expect(typeof factory).toBe("function");
    expect("Game2048" in globalThis).toBe(false);
  });

  it("declares the manifest its package holds", () => {
    expect(factory(sdk).manifest).toEqual(game2048.manifest);
    // What an installing host compares: the two as JSON.
    expect(JSON.parse(JSON.stringify(factory(sdk).manifest))).toEqual(
      (EXAMPLE_PACKAGES["2048"] as { manifest: unknown }).manifest,
    );
  });

  const goldens = readdirSync(GOLDENS_DIR)
    .filter((name) => name.endsWith(".replay.txt"))
    .sort();

  it("has 2048's goldens to pass", () => {
    expect(goldens.length).toBeGreaterThanOrEqual(4);
  });

  it.each(goldens)("plays %s exactly as the in-process game does", (file) => {
    const replay = parseReplay(readFileSync(GOLDENS_DIR + file, "utf8"), file);
    const module = localGame(factory(sdk));
    expect(checkReplay(module, replay)?.message).toBeUndefined();
    expect(checkReplay(module, replay, { advanceMs: 17 })?.message).toBeUndefined();
  });
});

describe("Dot's splash", () => {
  const text = read(DOT_SPLASH_FILE);

  it("is two frames of art in the splash golden's form", () => {
    const { game, splash } = parseSplash(text, DOT_SPLASH_FILE);
    expect(game).toBe("dot");
    expect(splash.frames).toHaveLength(2);
    expect(splash.frames[0]).not.toBe(splash.frames[1]);
    expect(splashText(dotManifest())).toBe(text);
  });

  it("is refused with the line that is wrong", () => {
    const lines = text.split("\n");
    const broken = (at: number, line: string) => () =>
      parseSplash(lines.map((old, i) => (i === at ? line : old)).join("\n"), "splash.txt");
    expect(broken(0, "game-splash 2")).toThrow('splash.txt:1: expected "game-splash 1"');
    expect(broken(2, "steps: 0:500 x")).toThrow("splash.txt:3: x is not a step such as 0:500");
    expect(broken(4, "frame 1")).toThrow('splash.txt:5: expected "frame 0"');
    expect(broken(10, lines[10]!.slice(1))).toThrow(
      'splash.txt:11: expected a row of 84 "#" and "."',
    );
    expect(() => parseSplash(lines.slice(0, 40).join("\n"), "splash.txt")).toThrow(
      "splash.txt:41:",
    );
  });
});
