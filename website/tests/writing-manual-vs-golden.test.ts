import { describe, expect, it } from "vite-plus/test";
import { COMPARISONS, difference, goldenPixels } from "../src/writing/figures/manual-vs-golden";

describe("ManualVsGolden's screens", () => {
  it("compare a full hand-drawn frame with its golden, and none of them match", async () => {
    for (const comparison of COMPARISONS) {
      const golden = goldenPixels(await comparison.load(), comparison.golden);
      expect(comparison.manual).toHaveLength(84 * 48);
      expect(golden).toHaveLength(84 * 48);
      expect(difference(comparison.manual, golden).count).toBeGreaterThan(0);
    }
  });

  it("lights exactly the pixels that differ", () => {
    const { pixels, count } = difference(Uint8Array.of(0, 1, 1, 0), Uint8Array.of(0, 1, 0, 1));
    expect([...pixels]).toEqual([0, 0, 1, 1]);
    expect(count).toBe(2);
  });
});
