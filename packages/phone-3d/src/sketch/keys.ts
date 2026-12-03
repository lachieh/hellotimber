// The drawing's keys on their own: each key's outline (from LINES) and its print (from INK), with
// its bounds, so a host can draw just the keypad in the drawing's line and make each key live.
// In the drawing's units (the phone 10 tall, SVG y down). Ids are the phone's key names as plain
// strings: the drawing doesn't know phone-core.
import { INK, LINES } from "./drawing";

export type SketchKeyId =
  | "navi"
  | "c"
  | "up"
  | "down"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "*"
  | "0"
  | "#";

/** x0, y0, x1, y1. */
export type Box = readonly [number, number, number, number];

/** A polygon's corners, x then y. */
export type Area = readonly (readonly [number, number])[];

export interface SketchKey {
  readonly id: SketchKeyId;
  /** The key's edge. The rocker's two ends share one: up's and down's are the same path. */
  readonly outline: string;
  /** What prints on it (fill even-odd). */
  readonly print: string;
  /** Where pressing it lands: the key's bounds, or its end of the rocker. */
  readonly area: Area;
  /** The bounds of `area`. */
  readonly hit: Box;
}

const subpaths = (d: string) => d.split(/(?=M)/).filter((part) => part.trim() !== "");

function boxOf(d: string): Box {
  const numbers = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  const xs = numbers.filter((_, index) => index % 2 === 0);
  const ys = numbers.filter((_, index) => index % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Which of LINES' subpaths is which key's edge (the order potrace traced them in). */
const OUTLINE_OF: Readonly<Record<Exclude<SketchKeyId, "up" | "down">, number>> & {
  readonly rocker: number;
} = {
  navi: 18,
  c: 16,
  rocker: 14,
  "1": 11,
  "2": 10,
  "3": 12,
  "4": 7,
  "5": 6,
  "6": 8,
  "7": 5,
  "8": 3,
  "9": 4,
  "*": 2,
  "0": 0,
  "#": 1,
};

const LINE_PARTS = subpaths(LINES);
const INK_PARTS = subpaths(INK).map((d) => ({ d, box: boxOf(d) }));

const corners = ([x0, y0, x1, y1]: Box): Area => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

function boxOfArea(area: Area): Box {
  const xs = area.map(([x]) => x);
  const ys = area.map(([, y]) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

const centre = ([x0, y0, x1, y1]: Box): readonly [number, number] => [(x0 + x1) / 2, (y0 + y1) / 2];

/** Whether a point is inside a polygon (even-odd ray cast). */
function contains(area: Area, [px, py]: readonly [number, number]): boolean {
  let inside = false;
  for (let i = 0, j = area.length - 1; i < area.length; j = i++) {
    const [xi, yi] = area[i]!;
    const [xj, yj] = area[j]!;
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The part of a polygon on the side of a line (through `at`, across `toward`) that `toward`
 *  points to: one clip of Sutherland–Hodgman. */
function halfOf(
  area: Area,
  at: readonly [number, number],
  toward: readonly [number, number],
): Area {
  const side = ([x, y]: readonly [number, number]) =>
    (x - at[0]) * toward[0] + (y - at[1]) * toward[1];
  const out: [number, number][] = [];
  for (let i = 0; i < area.length; i++) {
    const a = area[i]!;
    const b = area[(i + 1) % area.length]!;
    const sa = side(a);
    const sb = side(b);
    if (sa >= 0) out.push([a[0], a[1]]);
    if (sa >= 0 !== sb >= 0) {
      const t = sa / (sa - sb);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return out;
}

function key(id: SketchKeyId, index: number, area?: Area): SketchKey {
  const outline = LINE_PARTS[index]!;
  const where = area ?? corners(boxOf(outline));
  return {
    id,
    outline,
    print: INK_PARTS.filter((part) => contains(where, centre(part.box)))
      .map((part) => part.d)
      .join(""),
    area: where,
    hit: boxOfArea(where),
  };
}

/**
 * The rocker's two ends: split across its length, halfway between its two prints (up's arrow at
 * the top right, down's at the bottom left), as the key tips about its middle.
 */
function rockerEnds(): { up: Area; down: Area } {
  const bounds = boxOf(LINE_PARTS[OUTLINE_OF.rocker]!);
  const prints = INK_PARTS.filter((part) => contains(corners(bounds), centre(part.box)))
    .map((part) => centre(part.box))
    .sort((a, b) => a[1] - b[1]);
  const upPrint = prints[0]!;
  const downPrint = prints.at(-1)!;
  const middle = [(upPrint[0] + downPrint[0]) / 2, (upPrint[1] + downPrint[1]) / 2] as const;
  const toUp = [upPrint[0] - downPrint[0], upPrint[1] - downPrint[1]] as const;
  return {
    up: halfOf(corners(bounds), middle, toUp),
    down: halfOf(corners(bounds), middle, [-toUp[0], -toUp[1]]),
  };
}

const ROCKER = rockerEnds();

export const SKETCH_KEYS: readonly SketchKey[] = [
  key("navi", OUTLINE_OF.navi),
  key("c", OUTLINE_OF.c),
  key("up", OUTLINE_OF.rocker, ROCKER.up),
  key("down", OUTLINE_OF.rocker, ROCKER.down),
  ...(["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"] as const).map((id) =>
    key(id, OUTLINE_OF[id]),
  ),
];

/** The bounds around some keys' outlines, for a viewBox that shows just them. */
export function boundsOf(keys: readonly SketchKey[]): Box {
  const boxes = keys.map((each) => boxOf(each.outline));
  return [
    Math.min(...boxes.map((box) => box[0])),
    Math.min(...boxes.map((box) => box[1])),
    Math.max(...boxes.map((box) => box[2])),
    Math.max(...boxes.map((box) => box[3])),
  ];
}
