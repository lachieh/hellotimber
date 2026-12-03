import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_2017,
  circleCount,
  circleRadius,
  advanceCircle,
} from "../src/exp/website-2017/model";

describe("the July 2017 canvas", () => {
  it("retains the original palette, lettering, density and motion", () => {
    expect(DEFAULT_2017).toEqual({
      density: 1,
      minRadius: 0,
      maxRadius: 75,
      falloff: 300,
      easing: 2,
      speed: 1,
      background: "#0000ff",
      circleColor: "#ffffff",
      textColor: "#0000ff",
      text: "Ht",
      textSize: 200,
    });
    expect(circleCount(1096, 756, 1)).toBe(364);
    expect(circleCount(1000, 625, 1)).toBe(316);
    expect(circleCount(1000, 625, 0)).toBe(0);
  });

  it.each([
    [0, 75],
    [75, 65.625],
    [150, 37.5],
    [225, 9.375],
    [300, 0],
    [600, 0],
  ])("matches the original quadratic falloff at distance %s", (distance, radius) => {
    expect(circleRadius(distance, DEFAULT_2017)).toBeCloseTo(radius);
  });

  it("supports a base radius and a linear falloff", () => {
    const settings = { ...DEFAULT_2017, minRadius: 10, maxRadius: 90, easing: 1 };
    expect(circleRadius(0, settings)).toBe(90);
    expect(circleRadius(75, settings)).toBe(70);
    expect(circleRadius(300, settings)).toBe(10);
  });

  it("keeps the original drift at 60Hz and the same speed at 120Hz", () => {
    const circle = { x: 50, y: 50, dx: 0.6, dy: -0.3 };
    advanceCircle(circle, 1000, 600, DEFAULT_2017, 1000 / 60);
    expect(circle.x).toBeCloseTo(50.6);
    expect(circle.y).toBeCloseTo(49.7);
    const fasterDisplay = { x: 50, y: 50, dx: 0.6, dy: -0.3 };
    advanceCircle(fasterDisplay, 1000, 600, DEFAULT_2017, 1000 / 120);
    advanceCircle(fasterDisplay, 1000, 600, DEFAULT_2017, 1000 / 120);
    expect(fasterDisplay.x).toBeCloseTo(circle.x);
    expect(fasterDisplay.y).toBeCloseTo(circle.y);
  });

  it("wraps beyond the maximum radius, and stops drifting at speed zero", () => {
    const circle = { x: 1075, y: -75, dx: 1, dy: -1 };
    advanceCircle(circle, 1000, 600, DEFAULT_2017, 1000 / 60);
    expect(circle).toEqual({ x: -75, y: 675, dx: 1, dy: -1 });
    advanceCircle(circle, 1000, 600, { ...DEFAULT_2017, speed: 0 }, 1000 / 60);
    expect(circle).toEqual({ x: -75, y: 675, dx: 1, dy: -1 });
  });
});
