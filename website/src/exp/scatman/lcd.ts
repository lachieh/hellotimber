// What each performer's 84×48 LCD shows: a face whose mouth is the voice's own lips, a creature
// that opens with its level, or the Composer's notes. Pure: painters only write a Framebuffer.
import { STOCK_FONTS } from "@hellotimber/nokia-kit/ui/resources";
import { textWidth } from "@hellotimber/phone-screen";
import type { Framebuffer } from "@hellotimber/phone-screen";
import { RIFF_NOTES } from "./score/riff";

const WIDTH = 84;
const HEIGHT = 48;
const CENTRE = WIDTH / 2;

/** A mouth: how far the lips are apart (0 shut, 1 the widest the voice goes) and how rounded. */
export interface Mouth {
  readonly open: number;
  readonly round: number;
}

/** A filled ellipse, centred on a pixel. */
function ellipse(
  fb: Framebuffer,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  value: 0 | 1 = 1,
): void {
  for (let y = -ry; y <= ry; y++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.5) * (ry + 0.5)))));
    fb.fillRect(cx - half, cy + y, 2 * half + 1, 1, value);
  }
}

/** A line of `width` pixels, by the pixel. */
function line(
  fb: Framebuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width = 1,
  value: 0 | 1 = 1,
): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    fb.fillRect(x - Math.floor(width / 2), y - Math.floor(width / 2), width, width, value);
  }
}

function caption(fb: Framebuffer, text: string): void {
  const font = STOCK_FONTS.large;
  fb.drawTextCentered(font, text, HEIGHT - font.glyphHeight);
}

function eyes(fb: Framebuffer, y: number, gap: number, shut: boolean, size = 3): void {
  for (const x of [CENTRE - gap, CENTRE + gap]) {
    if (shut) fb.fillRect(x - size, y, 2 * size + 1, 2);
    else ellipse(fb, x, y, size, size);
  }
}

function mouth(
  fb: Framebuffer,
  y: number,
  { open, round }: Mouth,
  widest: number,
  tallest: number,
) {
  const rx = Math.round(widest - (widest - 5) * Math.min(1, round));
  const ry = Math.round(tallest * Math.min(1, open));
  if (ry < 1) {
    // Lips together: a line, shorter the more they purse.
    fb.fillRect(CENTRE - rx, y, 2 * rx + 1, 2);
    return;
  }
  ellipse(fb, CENTRE, y, rx, ry);
  // Wide open, the top teeth show.
  if (ry >= 4 && rx >= 8) fb.fillRect(CENTRE - rx + 4, y - ry + 1, 2 * (rx - 4) + 1, 2, 0);
}

export interface Face {
  readonly mouth: Mouth;
  readonly blink: boolean;
  /** What it is singing, set under the face. */
  readonly caption?: string;
}

/** A singer: two eyes, and the mouth the engine's lips made. */
export function paintFace(fb: Framebuffer, face: Face): void {
  fb.clear();
  if (face.caption === undefined) {
    eyes(fb, 12, 17, face.blink, 4);
    mouth(fb, 32, face.mouth, 17, 12);
    return;
  }
  eyes(fb, 6, 15, face.blink);
  mouth(fb, 21, face.mouth, 15, 9);
  caption(fb, face.caption);
}

export type Creature = "alligator" | "elephant" | "seal" | "songbird";

/** The alligator in profile: two long jaws of teeth, apart by `open`. */
function alligator(fb: Framebuffer, open: number): void {
  const gape = Math.round(open * 9);
  const upper = 20 - gape;
  const lower = 27 + Math.round(open * 5);
  // skull and eye
  ellipse(fb, 14, upper - 1, 11, 8);
  ellipse(fb, 12, upper - 5, 3, 3, 0);
  ellipse(fb, 12, upper - 5, 1, 1);
  // upper jaw, its nostril bump and teeth
  fb.fillRect(14, upper, 64, 5);
  ellipse(fb, 74, upper, 4, 3);
  for (let x = 28; x < 78; x += 6) {
    fb.fillRect(x, upper + 5, 3, 2);
    fb.fillRect(x + 1, upper + 7, 1, 1);
  }
  // lower jaw and teeth
  fb.fillRect(10, lower, 64, 4);
  ellipse(fb, 12, lower - 1, 8, 5);
  for (let x = 31; x < 74; x += 6) {
    fb.fillRect(x, lower - 2, 3, 2);
    fb.fillRect(x + 1, lower - 3, 1, 1);
  }
}

/** The elephant face on: ears, eyes, tusks, and a trunk that lifts to trumpet. */
function elephant(fb: Framebuffer, open: number): void {
  ellipse(fb, 13, 20, 12, 17);
  ellipse(fb, 70, 20, 12, 17);
  ellipse(fb, 13, 20, 8, 13, 0);
  ellipse(fb, 70, 20, 8, 13, 0);
  ellipse(fb, CENTRE, 18, 18, 16);
  ellipse(fb, CENTRE - 8, 13, 2, 2, 0);
  ellipse(fb, CENTRE + 8, 13, 2, 2, 0);
  // tusks
  line(fb, CENTRE - 9, 30, CENTRE - 13, 40, 2);
  line(fb, CENTRE + 9, 30, CENTRE + 13, 40, 2);
  // the trunk hangs at rest and swings up and out as it sounds
  const lift = Math.min(1, open * 1.4);
  const tipX = CENTRE + Math.round(lift * 30);
  const tipY = 46 - Math.round(lift * 38);
  const elbowX = CENTRE + Math.round(lift * 14);
  const elbowY = 44 - Math.round(lift * 6);
  // Cleared around first, so it reads where it crosses the ear.
  line(fb, elbowX, elbowY, tipX, tipY, 9, 0);
  line(fb, CENTRE, 24, elbowX, elbowY, 7);
  line(fb, elbowX, elbowY, tipX, tipY, 5);
  if (lift > 0.5) {
    // the blast
    for (const [dx, dy] of [
      [5, -6],
      [8, -2],
      [6, 3],
    ] as const) {
      line(fb, tipX + dx, tipY + dy, tipX + dx + 4, tipY + dy + Math.sign(dy) * 2, 1);
    }
  }
}

/** The seal face on: whiskers, nose, and a mouth that opens under it. */
function seal(fb: Framebuffer, open: number): void {
  ellipse(fb, CENTRE, 26, 28, 24);
  ellipse(fb, CENTRE, 28, 25, 21, 0);
  ellipse(fb, CENTRE - 12, 17, 4, 4);
  ellipse(fb, CENTRE + 12, 17, 4, 4);
  ellipse(fb, CENTRE, 26, 4, 2);
  for (const side of [-1, 1]) {
    for (const dy of [-3, 0, 3]) {
      line(fb, CENTRE + side * 8, 30 + dy / 3, CENTRE + side * 24, 30 + dy * 2);
    }
  }
  const ry = Math.round(open * 7);
  if (ry < 1) {
    line(fb, CENTRE - 6, 34, CENTRE, 36);
    line(fb, CENTRE, 36, CENTRE + 6, 34);
  } else {
    ellipse(fb, CENTRE, 34 + ry, 6, ry);
  }
}

/** The songbird in profile: a round head and a beak that opens. */
function songbird(fb: Framebuffer, open: number): void {
  ellipse(fb, 30, 30, 22, 17);
  ellipse(fb, 40, 18, 15, 13);
  ellipse(fb, 44, 15, 3, 3, 0);
  ellipse(fb, 45, 15, 1, 1);
  // wing
  line(fb, 16, 28, 34, 38, 1, 0);
  line(fb, 16, 32, 30, 40, 1, 0);
  // beak: two halves hinged at the head
  const gape = Math.round(open * 9);
  for (let i = 0; i < 20; i++) {
    const thick = Math.max(1, Math.round(4 - i / 5));
    fb.fillRect(53 + i, 18 - Math.round((gape * i) / 20) - thick, 1, thick);
    fb.fillRect(53 + i, 19 + Math.round((gape * i) / 20), 1, thick);
  }
  if (gape > 4) {
    // notes
    for (const [x, y] of [
      [77, 6],
      [70, 34],
    ] as const) {
      ellipse(fb, x, y + 5, 2, 1);
      fb.fillRect(x + 2, y, 1, 6);
    }
  }
}

const CREATURES: Readonly<Record<Creature, (fb: Framebuffer, open: number) => void>> = {
  alligator,
  elephant,
  seal,
  songbird,
};

/** A creature, opened by `open` (0 at rest, 1 at its loudest). */
export function paintCreature(fb: Framebuffer, creature: Creature, open: number): void {
  fb.clear();
  CREATURES[creature](fb, Math.min(1, Math.max(0, open)));
}

const TOKEN_GAP = 3;
const LINE_PITCH = 9;

/** The riff's tokens laid out in lines the LCD's width, as the Composer wraps them. */
function composerLines(): { text: string; x: number; index: number }[][] {
  const font = STOCK_FONTS.small;
  const lines: { text: string; x: number; index: number }[][] = [[]];
  let x = 1;
  RIFF_NOTES.forEach((note, index) => {
    const width = textWidth(font, note.token);
    if (x + width > WIDTH - 1) {
      lines.push([]);
      x = 1;
    }
    lines.at(-1)!.push({ text: note.token, x, index });
    x += width + TOKEN_GAP;
  });
  return lines;
}

let composerLayout: ReturnType<typeof composerLines> | undefined;

/** The Composer's notes, the one sounding (`index`, or none) in inverse video. */
export function paintComposer(fb: Framebuffer, index: number | undefined): void {
  fb.clear();
  const font = STOCK_FONTS.small;
  composerLayout ??= composerLines();
  const rows = Math.floor(HEIGHT / LINE_PITCH);
  const current = composerLayout.findIndex((tokens) => tokens.some((t) => t.index === index));
  // Scroll a line at a time, keeping the sounding one off the last row.
  const top = Math.max(0, Math.min(composerLayout.length - rows, current - rows + 2));
  composerLayout.slice(top, top + rows).forEach((tokens, row) => {
    for (const token of tokens) {
      const y = 1 + row * LINE_PITCH;
      const lit = token.index === index;
      if (lit)
        fb.fillRect(token.x - 1, y - 1, textWidth(font, token.text) + 1, font.glyphHeight + 1);
      fb.drawText(font, token.text, token.x, y, { color: lit ? 0 : 1 });
    }
  });
}

/** The framebuffer as rows of `#` and `.`, for tests and for looking at. */
export function lcdArt(fb: Framebuffer): string[] {
  const rows: string[] = [];
  for (let y = 0; y < fb.height; y++) {
    let row = "";
    for (let x = 0; x < fb.width; x++) row += fb.getPixel(x, y) === 1 ? "#" : ".";
    rows.push(row);
  }
  return rows;
}
