import { expect, it } from "vite-plus/test";
import { batteryBars } from "./battery";

it("maps charge to the ladder's bars: none only at empty, then a bar per quarter", () => {
  const bars = (levels: number[]) => levels.map(batteryBars);
  expect(bars([0])).toEqual([0]);
  expect(bars([0.5, 1, 25])).toEqual([1, 1, 1]);
  expect(bars([25.01, 26, 50])).toEqual([2, 2, 2]);
  expect(bars([50.01, 75])).toEqual([3, 3]);
  expect(bars([75.01, 82, 100])).toEqual([4, 4, 4]);
});
