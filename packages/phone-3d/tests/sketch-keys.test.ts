import { describe, expect, it } from "vite-plus/test";
import { boundsOf, SKETCH_KEYS, type SketchKeyId } from "../src/sketch";

const keyById = (id: SketchKeyId) => SKETCH_KEYS.find((key) => key.id === id)!;
/** Where a key's press area sits: its centroid (each rocker end the centre of its own half). */
const middle = (id: SketchKeyId) => {
  const { area } = keyById(id);
  let twice = 0;
  let x = 0;
  let y = 0;
  for (const [i, [x0, y0]] of area.entries()) {
    const [x1, y1] = area[(i + 1) % area.length]!;
    const cross = x0 * y1 - x1 * y0;
    twice += cross;
    x += (x0 + x1) * cross;
    y += (y0 + y1) * cross;
  }
  return { x: x / (3 * twice), y: y / (3 * twice) };
};

describe("the drawing's keys", () => {
  it("has the sixteen the phone presses, each with its own print", () => {
    expect(SKETCH_KEYS.map((key) => key.id)).toEqual([
      "navi",
      "c",
      "up",
      "down",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "*",
      "0",
      "#",
    ]);
    for (const key of SKETCH_KEYS) {
      expect(key.outline, key.id).toMatch(/^M/);
      expect(key.print, key.id).toMatch(/^M/);
    }
    expect(new Set(SKETCH_KEYS.map((key) => key.print)).size).toBe(SKETCH_KEYS.length);
  });

  it("lays the digits out as the phone does: rows of three, 1 2 3 down to * 0 #", () => {
    const rows = [
      ["1", "2", "3"],
      ["4", "5", "6"],
      ["7", "8", "9"],
      ["*", "0", "#"],
    ] as const;
    for (const [index, row] of rows.entries()) {
      const [left, centre, right] = row.map(middle);
      expect(left!.x).toBeLessThan(centre!.x);
      expect(centre!.x).toBeLessThan(right!.x);
      if (index > 0) expect(middle(rows[index - 1]![1]).y).toBeLessThan(centre!.y);
    }
  });

  it("puts the NaviKey, C and the rocker above the digits, up over down", () => {
    for (const id of ["navi", "c", "up", "down"] as const) {
      expect(middle(id).y).toBeLessThan(middle("2").y);
    }
    expect(middle("c").x).toBeLessThan(middle("navi").x);
    expect(middle("up").y).toBeLessThan(middle("down").y);
    expect(keyById("up").outline).toBe(keyById("down").outline);
  });

  it("splits the rocker across its length: up's end top right, down's bottom left", () => {
    const up = keyById("up");
    const down = keyById("down");
    // A diagonal cut: each end is a polygon, not the rocker's box cut in half across.
    expect(up.area.length).toBeGreaterThanOrEqual(3);
    expect(down.area.length).toBeGreaterThanOrEqual(3);
    expect(middle("up").x).toBeGreaterThan(middle("down").x);
    expect(middle("up").y).toBeLessThan(middle("down").y);
    // The two ends tile the rocker's box: their areas add up to it.
    const area = (corners: readonly (readonly [number, number])[]) =>
      Math.abs(
        corners.reduce((sum, [x, y], i) => {
          const [nx, ny] = corners[(i + 1) % corners.length]!;
          return sum + x * ny - nx * y;
        }, 0) / 2,
      );
    const [x0, y0, x1, y1] = boundsOf([up]);
    expect(area(up.area) + area(down.area)).toBeCloseTo((x1 - x0) * (y1 - y0));
    expect(up.print).not.toBe(down.print);
  });

  it("bounds a set of keys", () => {
    const [x0, y0, x1, y1] = boundsOf(SKETCH_KEYS);
    expect(x0).toBeLessThan(middle("1").x);
    expect(x1).toBeGreaterThan(middle("3").x);
    expect(y0).toBeLessThan(middle("navi").y);
    expect(y1).toBeGreaterThan(middle("0").y);
  });
});
