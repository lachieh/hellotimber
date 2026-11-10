// Renders views of a Doom session for judging the LCD conversion by eye (plan 34 Task 3).
//
//   mise exec -- vp run @hellotimber/nokia-doom#review
//       the scenes below, to docs/plans/assets/34/
//   mise exec -- vp run @hellotimber/nokia-doom#review --keys "…" --at 1000,2500 [--out dir] [--level n]
//       any moments of any session, to .cache/review/
//
// Each moment gives `<name>.png` (the LCD, 84×48), `<name>-6x.png` and `<name>-sheet.png`: the
// engine's 320×200 frame in grey beside Task 2's plain threshold of that frame and the LCD.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { crc32, deflateSync } from "node:zlib";
import { DOOM_WASM_URL } from "../src/index.ts";
import { LCD_HEIGHT, LCD_WIDTH, framePng } from "./png.ts";
import { parseKeys } from "./session.ts";

const SOURCE_WIDTH = 320;
const SOURCE_HEIGHT = 200;
const KEY_CODES: Record<string, number> = { "*": 10, "#": 11, up: 12, down: 13 };

export interface Scene {
  readonly name: string;
  readonly keys: string;
  readonly at: number;
}

/** To the door of the computer room, through it, and a shot at the two zombiemen inside. */
const TO_CORRIDOR =
  "100:2+ 2300:2- 2400:6+ 3220:6- 3300:2+ 4050:2- 4200:4+ 5020:4- 5100:2+ 6500:2-";
const TO_FIGHT = `${TO_CORRIDOR} 6600:6+ 7420:6- 7500:2+ 8200:2- 8300:1+ 8550:1- 8700:2+ 9100:2- 9200:0+ 9400:0- 10300:2+ 12000:2- 12100:5+ 12300:5-`;

/** The views Lachlan reviews: E1M1 at skill 3. */
export const SCENES: readonly Scene[] = [
  { name: "first-room", keys: "", at: 500 },
  { name: "corridor", keys: TO_CORRIDOR, at: 5800 },
  { name: "doorway", keys: TO_FIGHT, at: 10_300 },
  { name: "fight-far", keys: TO_FIGHT, at: 12_250 },
  { name: "fight", keys: TO_FIGHT, at: 14_200 },
  { name: "hurt", keys: TO_FIGHT, at: 15_800 },
  { name: "automap", keys: `${TO_CORRIDOR} 6600:*+ 6800:*-`, at: 7000 },
];
/** The scene that also gets Task 2's threshold on its own, as the before of a before and after. */
const BEFORE = "first-room";

interface Exports {
  memory: WebAssembly.Memory;
  update(ms: number): number;
  key_down(key: number, ms: number): number;
  key_up(key: number, ms: number): number;
  draw(): number;
  lcd_test_screen(): number;
  lcd_test_palette(): number;
  lcd_test_grab(): void;
}

export interface View {
  /** 320×200 luminances of the engine's frame. */
  readonly source: Uint8Array;
  /** Task 2's conversion of that frame: ink where an LCD pixel is darker than the frame's mean. */
  readonly threshold: Uint8Array;
  /** The packed frame the game drew. */
  readonly lcd: Uint8Array;
}

function luminances(screen: Uint8Array, palette: Uint8Array): Uint8Array {
  return screen.map((index) => {
    const at = index * 3;
    return (palette[at]! * 77 + palette[at + 1]! * 150 + palette[at + 2]! * 29) >> 8;
  });
}

/** Task 2's `lcd_convert`, kept here for the comparison. */
export function threshold(source: Uint8Array): Uint8Array {
  const means = new Uint8Array(LCD_WIDTH * LCD_HEIGHT);
  let total = 0;
  for (let y = 0; y < LCD_HEIGHT; y++) {
    const top = Math.floor((y * SOURCE_HEIGHT) / LCD_HEIGHT);
    const bottom = Math.floor(((y + 1) * SOURCE_HEIGHT) / LCD_HEIGHT);
    for (let x = 0; x < LCD_WIDTH; x++) {
      const left = Math.floor((x * SOURCE_WIDTH) / LCD_WIDTH);
      const right = Math.floor(((x + 1) * SOURCE_WIDTH) / LCD_WIDTH);
      let sum = 0;
      for (let row = top; row < bottom; row++) {
        for (let column = left; column < right; column++) {
          sum += source[row * SOURCE_WIDTH + column]!;
        }
      }
      const mean = Math.floor(sum / ((bottom - top) * (right - left)));
      means[y * LCD_WIDTH + x] = mean;
      total += mean;
    }
  }
  const level = Math.floor(total / means.length);
  const packed = new Uint8Array(504);
  means.forEach((mean, i) => {
    if (mean < level) packed[i >> 3]! |= 0x80 >> (i & 7);
  });
  return packed;
}

/** Plays one session at `level` with `keys` and returns the view standing at each of `moments`. */
export function views(
  wasm: Uint8Array<ArrayBuffer>,
  keys: string,
  moments: readonly number[],
  level = 3,
): View[] {
  const module = new WebAssembly.Module(wasm);
  const nokia: Record<string, (...args: number[]) => number> = {};
  for (const entry of WebAssembly.Module.imports(module)) nokia[entry.name] = () => 0;
  nokia["level"] = () => level;
  nokia["choice"] = () => -1;
  const game = new WebAssembly.Instance(module, { nokia }).exports as unknown as Exports;
  const bytes = (at: number, length: number): Uint8Array =>
    new Uint8Array(game.memory.buffer, at, length).slice();

  const events = parseKeys(keys);
  const out: View[] = [];
  let next = 0;
  let lcd: Uint8Array = new Uint8Array(504);
  let wake = 0;
  for (const moment of [...moments].sort((a, b) => a - b)) {
    for (;;) {
      const event = events[next];
      const at = Math.min(event?.at ?? Infinity, wake);
      if (at > moment) break;
      if (event !== undefined && event.at === at) {
        next++;
        const code = KEY_CODES[event.key] ?? Number(event.key);
        if (event.down) game.key_down(code, at);
        else game.key_up(code, at);
      } else {
        wake = at + game.update(at);
      }
      const drawn = game.draw();
      if (drawn >= 0) lcd = bytes(drawn, 504);
    }
    game.lcd_test_grab();
    const source = luminances(
      bytes(game.lcd_test_screen(), SOURCE_WIDTH * SOURCE_HEIGHT),
      bytes(game.lcd_test_palette(), 768),
    );
    out.push({ source, threshold: threshold(source), lcd });
  }
  return out;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function greyPng(pixels: Uint8Array, width: number, height: number): Uint8Array {
  const rows = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y++) {
    rows.set(pixels.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8); // 8 bits deep, grey
  return Buffer.concat([
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

const SHEET_SCALE = 5;
const SHEET_GAP = 10;
const PANEL_WIDTH = LCD_WIDTH * SHEET_SCALE;
const PANEL_HEIGHT = LCD_HEIGHT * SHEET_SCALE;

/** The source, the threshold and the LCD side by side on mid grey. */
export function sheetPng(view: View): Uint8Array {
  const width = SOURCE_WIDTH + PANEL_WIDTH * 2 + SHEET_GAP * 4;
  const height = PANEL_HEIGHT + SHEET_GAP * 2;
  const pixels = new Uint8Array(width * height).fill(128);
  for (let y = 0; y < SOURCE_HEIGHT; y++) {
    pixels.set(
      view.source.subarray(y * SOURCE_WIDTH, (y + 1) * SOURCE_WIDTH),
      (y + SHEET_GAP) * width + SHEET_GAP,
    );
  }
  [view.threshold, view.lcd].forEach((packed, panel) => {
    const left = SOURCE_WIDTH + SHEET_GAP * 2 + panel * (PANEL_WIDTH + SHEET_GAP);
    for (let y = 0; y < PANEL_HEIGHT; y++) {
      for (let x = 0; x < PANEL_WIDTH; x++) {
        const bit = Math.floor(y / SHEET_SCALE) * LCD_WIDTH + Math.floor(x / SHEET_SCALE);
        const ink = packed[bit >> 3]! & (0x80 >> (bit & 7));
        pixels[(y + SHEET_GAP) * width + left + x] = ink ? 0x40 : 0xe0;
      }
    }
  });
  return greyPng(pixels, width, height);
}

function write(out: string, name: string, view: View): void {
  writeFileSync(join(out, `${name}.png`), framePng(view.lcd, 1));
  writeFileSync(join(out, `${name}-6x.png`), framePng(view.lcd, 6));
  writeFileSync(join(out, `${name}-sheet.png`), sheetPng(view));
}

function main(): void {
  const { values } = parseArgs({
    options: {
      keys: { type: "string" },
      at: { type: "string", default: "0" },
      level: { type: "string", default: "3" },
      out: { type: "string" },
    },
  });
  let wasm: Uint8Array<ArrayBuffer>;
  try {
    wasm = new Uint8Array(readFileSync(DOOM_WASM_URL));
  } catch {
    throw new Error("dist/doom.wasm is absent: run `vp run @hellotimber/nokia-doom#build` first");
  }
  const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

  if (values.keys === undefined) {
    const out = resolve(values.out ?? here("../../../docs/plans/assets/34"));
    mkdirSync(out, { recursive: true });
    for (const scene of SCENES) {
      const view = views(wasm, scene.keys, [scene.at])[0]!;
      write(out, scene.name, view);
      if (scene.name === BEFORE) {
        writeFileSync(join(out, `${scene.name}-threshold.png`), framePng(view.threshold, 1));
        writeFileSync(join(out, `${scene.name}-threshold-6x.png`), framePng(view.threshold, 6));
      }
    }
    console.log(`wrote ${SCENES.length} scenes to ${out}`);
    return;
  }
  const out = resolve(values.out ?? here("../.cache/review"));
  mkdirSync(out, { recursive: true });
  const moments = values.at.split(",").map(Number);
  views(wasm, values.keys, moments, Number(values.level)).forEach((view, i) => {
    write(out, String(moments[i]).padStart(6, "0"), view);
  });
  console.log(`wrote ${moments.length} moments to ${out}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
